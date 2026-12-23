import type { ServerRef } from "@opencode/plugin/gui"
import { trimPatchContext } from "@pierre/diffs"
import type { ChangedFile } from "./state"

/**
 * The server's API has no commit log, so these read it with `git` through its shell. A shell runs without asking the
 * user, so the commands are fixed: the only values put into one are a ref and a commit hash, both checked first.
 */

export interface Commit {
  readonly hash: string
  readonly short: string
  readonly author: string
  /** Seconds since the epoch. */
  readonly time: number
  readonly subject: string
}

export interface Workspace {
  readonly server: ServerRef
  readonly directory: string
}

/** The most commits listed for a branch, and on a branch without a base. */
const BRANCH_LIMIT = 100
const NO_BASE_LIMIT = 20

/** A commit whose diff is longer than this is not read into the panel. */
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024

const COMMAND_TIMEOUT = 30_000
const PAGE_BYTES = 65_536
const POLL_MS = 50

/** A diff with more lines than this keeps only the lines around its changes, so the panel's size limit counts those. */
const WHOLE_FILE_LINES = 1200

const HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
/** A full ref name without anything a shell would read as more than text. */
const REF = /^refs\/(?:heads|remotes)\/[\p{L}\p{M}\p{N}_.\/+-]+$/u

export class OutputTooLarge extends Error {}

/** Runs one command in the workspace and returns its whole output. */
async function run({ server, directory }: Workspace, command: string): Promise<string> {
  const client = server.client
  const location = { directory }
  const { data: created } = await client.shell.create({ location, cwd: directory, command, timeout: COMMAND_TIMEOUT })
  const id = created.id

  try {
    let info = created

    while (info.status === "running") {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
      info = (await client.shell.get({ id, location })).data
    }

    if (info.status !== "exited" || info.exit !== 0) throw new Error(`${command}: ${info.status} ${info.exit ?? ""}`)

    const read = async (limit: number) => {
      const { data } = await client.shell.output({ id, location, cursor: 0, limit })

      if (data.truncated) throw new Error(`${command}: output truncated`)
      if (data.size > MAX_OUTPUT_BYTES) throw new OutputTooLarge(`${command}: ${data.size} bytes`)

      return data
    }

    // Longer output is read again in one piece, not page by page: a 2.2.5 server cuts pages at any byte, and so breaks
    // a character in two.
    let data = await read(PAGE_BYTES)

    if (data.cursor < data.size) data = await read(data.size)
    if (data.cursor < data.size) throw new Error(`${command}: output incomplete`)

    return data.output
  } finally {
    await client.shell.remove({ id, location }).catch(() => {})
  }
}

/**
 * The branch's base, if the server can tell. It refuses with "Choose a review base" when several branches could be it,
 * or none is checked out.
 */
async function findBase({ server, directory }: Workspace) {
  try {
    return (await server.client.vcs.base({ location: { directory } })).data
  } catch (error) {
    const refused = error as { _tag?: string; service?: string } | undefined

    if (refused?._tag !== "ServiceUnavailableError" || refused.service !== "vcs") throw error

    console.warn(error)

    return undefined
  }
}

/** A branch's or HEAD's reflog, newest first. */
async function readReflog(workspace: Workspace, ref: string) {
  const output = await run(
    workspace,
    `git --no-pager log -g -z --no-show-signature --no-color --date=unix --format=%H%x00%gd%x00%gs ${ref} --`,
  )
  const fields = output.split("\0")
  const entries: { hash: string; time: string; subject: string }[] = []

  for (let i = 0; i + 2 < fields.length; i += 3) {
    const hash = /[0-9a-f]{40,64}$/.exec(fields[i]!)?.[0]
    const time = /@\{(\d+)\}$/.exec(fields[i + 1]!)?.[1]

    if (hash && time) entries.push({ hash, time, subject: fields[i + 2]! })
  }

  return entries
}

/**
 * Where a branch was created from, as the reflogs tell it, for a branch the server knows no base of: the branch that was
 * checked out then, or else the commit the branch started at.
 */
async function findStart(workspace: Workspace, branch: string): Promise<string | undefined> {
  const ref = `refs/heads/${branch}`

  if (!REF.test(ref)) return undefined

  const created = (await readReflog(workspace, ref)).at(-1)

  if (!created?.subject.startsWith("branch: Created from ")) return undefined

  // Only the switch made along with the branch names where it came from; a later switch to it can be from anywhere.
  if (created.subject === "branch: Created from HEAD") {
    const prefix = "checkout: moving from "
    const suffix = ` to ${branch}`
    const move = (await readReflog(workspace, "HEAD")).find(
      (entry) =>
        entry.hash === created.hash &&
        entry.time === created.time &&
        entry.subject.startsWith(prefix) &&
        entry.subject.endsWith(suffix),
    )
    const from = move && `refs/heads/${move.subject.slice(prefix.length, -suffix.length)}`

    if (from && REF.test(from)) {
      const found = await run(workspace, `git --no-pager for-each-ref ${from}`)

      // The pattern also matches the refs below it, and a detached HEAD leaves a hash that names no branch.
      if (found.split("\n").some((line) => line.endsWith(`\t${from}`))) return from
    }
  }

  // The start commit stands for the branch only while it is still part of it.
  const outside = await run(workspace, `git --no-pager rev-list -n 1 ${created.hash} --not HEAD --`)

  return outside.includes(created.hash) ? undefined : created.hash
}

/**
 * The branch's commits since its base, or since where it was created from, newest first; the latest commits on a branch
 * that has neither.
 */
export async function listCommits(workspace: Workspace): Promise<readonly Commit[]> {
  const [vcs, found] = await Promise.all([
    workspace.server.client.vcs.get({ location: { directory: workspace.directory } }),
    findBase(workspace),
  ])
  // The default branch's base can be its own upstream, which would list only what is not pushed.
  let base = found?.name === vcs.data?.branch?.current ? undefined : found

  // A name a shell could read as more than text never goes into a command; the branch is listed as one without a base.
  if (base && !REF.test(base.ref)) {
    console.warn(`base ref not used: ${base.ref}`)
    base = undefined
  }

  let start = base?.ref
  const { current, default: main } = vcs.data?.branch ?? {}

  // The default branch is not one created from another, whatever its reflog says about the switches to it.
  if (!found && current && current !== main) {
    start = await findStart(workspace, current).catch((error) => {
      console.warn(error)

      return undefined
    })
  }

  // --ignore-missing lists nothing, without failing, in a repository that has no commit yet.
  const range = start ? `-n ${BRANCH_LIMIT} ${start}..HEAD` : `-n ${NO_BASE_LIMIT} --ignore-missing HEAD`
  const output = await run(
    workspace,
    `git --no-pager log -z --no-show-signature --no-color --encoding=UTF-8 --format=%H%x00%h%x00%an%x00%at%x00%s ${range} --`,
  )

  return parseLog(output)
}

export function parseLog(output: string): readonly Commit[] {
  const fields = output.split("\0")
  const commits: Commit[] = []

  for (let i = 0; i + 4 < fields.length; i += 5) {
    // Anything the shell printed before git's output sticks to the first field.
    const hash = /[0-9a-f]{40,64}$/.exec(fields[i]!)?.[0]

    if (!hash) continue

    commits.push({
      hash,
      short: fields[i + 1]!,
      author: fields[i + 2]!,
      time: Number(fields[i + 3]),
      subject: fields[i + 4]!,
    })
  }

  return commits
}

/** The files one commit changed. A merge is compared with its first parent. */
export async function commitFiles(workspace: Workspace, hash: string): Promise<readonly ChangedFile[]> {
  if (!HASH.test(hash)) throw new Error("not a commit hash")

  const output = await run(
    workspace,
    "git --no-pager -c core.quotepath=off -c diff.relative=false -c diff.suppressBlankEmpty=false" +
      " -c log.showRoot=true show --no-color --no-ext-diff --no-textconv --no-show-signature" +
      " --format= --patch --diff-merges=first-parent --find-renames --unified=1000000" +
      // Settings of the user's git must not change what is parsed, and a viewed mark must not change as the
      // repository grows and git's short hashes get longer.
      " --submodule=short --full-index" +
      ` --src-prefix=a/ --dst-prefix=b/ ${hash} --`,
  )

  return parseShow(output)
}

export function parseShow(output: string): readonly ChangedFile[] {
  const files = new Map<string, ChangedFile>()

  // Only a line feed ends a line of git's output. A multiline regex would also split on a carriage return or U+2028
  // inside a file's content, and so invent files out of it.
  for (const patch of output.split(/(?<=\n)(?=diff --git )/)) {
    if (!patch.startsWith("diff --git ")) continue

    const file = parseFile(patch)
    const first = files.get(file.file)

    // Git shows a change of a file's type, as to a symlink, as its deletion and then its addition.
    files.set(file.file, first ? changedType(first, file) : file)
  }

  return [...files.values()]
}

/** The start of the first hunk, or -1. */
function hunkStart(patch: string): number {
  const at = patch.indexOf("\n@@ ")

  return at === -1 ? -1 : at + 1
}

function parseFile(patch: string): ChangedFile {
  const start = hunkStart(patch)
  const header = (start === -1 ? patch : patch.slice(0, start)).split("\n")
  const lines = start === -1 ? [] : patch.slice(start).split("\n")
  const added = header.some((line) => line.startsWith("new file mode "))
  const deleted = header.some((line) => line.startsWith("deleted file mode "))

  return {
    file: filePath(header, deleted),
    patch: lines.length > WHOLE_FILE_LINES ? trim(patch) : patch,
    additions: lines.filter((line) => line.startsWith("+")).length,
    deletions: lines.filter((line) => line.startsWith("-")).length,
    status: added ? "added" : deleted ? "deleted" : "modified",
  }
}

/** One modification out of a deletion and an addition of the same path, so it is one row and draws both sides. */
function changedType(before: ChangedFile, after: ChangedFile): ChangedFile {
  const mode = (patch: string, kind: string) => new RegExp(`\n${kind} file mode (\\d+)\n`).exec(patch)?.[1]
  const body = (patch: string) => {
    const start = hunkStart(patch)

    return start === -1 ? "" : patch.slice(patch.indexOf("\n", start) + 1)
  }
  const range = (count: number) => `${count === 0 ? 0 : 1},${count}`
  const side = (patch: string, marker: string) => patch.split("\n").find((line) => line.startsWith(marker))
  const lines = body(before.patch) + body(after.patch)

  return {
    file: after.file,
    patch: [
      before.patch.slice(0, before.patch.indexOf("\n")),
      `old mode ${mode(before.patch, "deleted")}`,
      `new mode ${mode(after.patch, "new")}`,
      side(before.patch, "--- ") ?? `--- a/${after.file}`,
      side(after.patch, "+++ ") ?? `+++ b/${after.file}`,
      lines ? `@@ -${range(before.deletions)} +${range(after.additions)} @@\n${lines}` : "",
    ].join("\n"),
    source: before.patch + after.patch,
    additions: after.additions,
    deletions: before.deletions,
    status: "modified",
  }
}

function trim(patch: string): string {
  // The library's trimming keeps every line before this marker when the last line of the file is unchanged.
  return trimPatchContext(patch.replace(/(\n [^\n]*\n)\\ No newline at end of file\n*$/, "$1"), 3)
}

/** The path a file has after the commit, or had before it when the commit deleted it. */
function filePath(header: readonly string[], deleted: boolean): string {
  const after = (marker: string) => header.find((line) => line.startsWith(marker))?.slice(marker.length)
  const renamed = after("rename to ")

  // Unlike the other lines, this one has the path without the a/ or b/ prefix.
  if (renamed) return unquote(renamed)

  // Git ends the line of a path with a space in it with a tab.
  const named = after(deleted ? "--- " : "+++ ")?.replace(/\t$/, "")

  if (named) return unquote(named).replace(/^[ab]\//, "")

  // A binary or mode-only change names the file only in its first line, the same path twice.
  const both = header[0]!.slice("diff --git ".length)

  return unquote(both.slice(Math.floor(both.length / 2) + 1)).replace(/^b\//, "")
}

/** Git puts a path with a quote, a backslash or a control character in quotes, with C escapes. */
function unquote(path: string): string {
  if (!path.startsWith('"')) return path

  const escapes: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" }

  return path
    .slice(1, -1)
    .replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
      code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (escapes[code] ?? code),
    )
}
