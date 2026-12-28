import { CONTEXT_LINES, pacer, unquote, type ChangedFile } from "./model"

/**
 * The server's API has no commit log, so these read it with `git`. Git is run with a list of arguments, not through a
 * shell, so a ref or a path is never read as a command.
 */

/** Runs `git` in the workspace with these arguments and returns its whole output. */
export type Git = (args: readonly string[]) => Promise<string>

export interface Commit {
  readonly hash: string
  readonly short: string
  readonly author: string
  /** Seconds since the epoch. */
  readonly time: number
  readonly subject: string
}

/** What the server says about the workspace's branches. */
export interface Branches {
  readonly current?: string
  readonly default?: string
  /** The branch's base, if the server can tell; it refuses when several branches could be it. */
  readonly base?: { readonly name: string; readonly ref: string }
}

/** The most commits listed for a branch, and on a branch without a base. */
const BRANCH_LIMIT = 100
const NO_BASE_LIMIT = 20

const HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/

/** A branch's or HEAD's reflog, newest first. */
async function readReflog(git: Git, ref: string) {
  const output = await git(["log", "-g", "-z", "--no-show-signature", "--no-color", "--date=unix", "--format=%H%x00%gd%x00%gs", ref, "--"])
  const fields = output.split("\0")
  const entries: { hash: string; time: string; subject: string }[] = []

  for (let i = 0; i + 2 < fields.length; i += 3) {
    const hash = fields[i]!.trim()
    const time = /@\{(\d+)\}$/.exec(fields[i + 1]!)?.[1]

    if (hash && time) entries.push({ hash, time, subject: fields[i + 2]! })
  }

  return entries
}

/**
 * Where a branch was created from, as the reflogs tell it, for a branch the server knows no base of: the branch that was
 * checked out then, or else the commit the branch started at.
 */
async function findStart(git: Git, branch: string): Promise<string | undefined> {
  const ref = `refs/heads/${branch}`
  const created = (await readReflog(git, ref)).at(-1)

  if (!created?.subject.startsWith("branch: Created from ")) return undefined

  // Only the switch made along with the branch names where it came from; a later switch to it can be from anywhere.
  if (created.subject === "branch: Created from HEAD") {
    const prefix = "checkout: moving from "
    const suffix = ` to ${branch}`
    const move = (await readReflog(git, "HEAD")).find(
      (entry) =>
        entry.hash === created.hash &&
        entry.time === created.time &&
        entry.subject.startsWith(prefix) &&
        entry.subject.endsWith(suffix),
    )
    const from = move && `refs/heads/${move.subject.slice(prefix.length, -suffix.length)}`

    if (from) {
      const found = await git(["for-each-ref", "--", from])

      // The pattern also matches the refs below it, and a detached HEAD leaves a hash that names no branch.
      if (found.split("\n").some((line) => line.endsWith(`\t${from}`))) return from
    }
  }

  // The start commit stands for the branch only while it is still part of it.
  const outside = await git(["rev-list", "-n", "1", created.hash, "--not", "HEAD", "--"])

  return outside.includes(created.hash) ? undefined : created.hash
}

/**
 * The branch's commits since its base, or since where it was created from, newest first; the latest commits on a branch
 * that has neither.
 */
export async function listCommits(git: Git, branches: Branches): Promise<readonly Commit[]> {
  const { current, default: main, base: found } = branches
  // The default branch's base can be its own upstream, which would list only what is not pushed.
  let start = found && found.name !== current && found.ref.startsWith("refs/") ? found.ref : undefined

  // The default branch is not one created from another, whatever its reflog says about the switches to it.
  if (!found && current && current !== main) {
    start = await findStart(git, current).catch((error) => {
      console.warn(error)

      return undefined
    })
  }

  // --ignore-missing lists nothing, without failing, in a repository that has no commit yet.
  const range = start
    ? ["-n", String(BRANCH_LIMIT), `${start}..HEAD`]
    : ["-n", String(NO_BASE_LIMIT), "--ignore-missing", "HEAD"]
  const output = await git([
    "log", "-z", "--no-show-signature", "--no-color", "--encoding=UTF-8", "--format=%H%x00%h%x00%an%x00%at%x00%s",
    ...range,
    "--",
  ])

  return parseLog(output)
}

export function parseLog(output: string): readonly Commit[] {
  const fields = output.split("\0")
  const commits: Commit[] = []

  for (let i = 0; i + 4 < fields.length; i += 5) {
    const hash = fields[i]!.trim()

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
export async function commitFiles(
  git: Git,
  hash: string,
  pause: () => Promise<unknown>,
): Promise<readonly ChangedFile[]> {
  if (!HASH.test(hash)) throw new Error("not a commit hash")

  // Settings of the user's git must not change what is parsed, and a viewed mark must not change as the repository
  // grows and git's short hashes get longer.
  const output = await git([
    "-c", "core.quotepath=off",
    "-c", "diff.relative=false",
    "-c", "diff.suppressBlankEmpty=false",
    "-c", "log.showRoot=true",
    "show", "--no-color", "--no-ext-diff", "--no-textconv", "--no-show-signature", "--format=", "--patch",
    "--diff-merges=first-parent", "--find-renames", `--unified=${CONTEXT_LINES}`, "--submodule=short", "--full-index",
    "--src-prefix=a/", "--dst-prefix=b/", hash, "--",
  ])

  return parseShow(output, pause)
}

export async function parseShow(output: string, pause: () => Promise<unknown>): Promise<readonly ChangedFile[]> {
  const files = new Map<string, ChangedFile>()
  const pace = pacer(pause)

  // Only a line feed ends a line of git's output. A multiline regex would also split on a carriage return or U+2028
  // inside a file's content, and so invent files out of it.
  for (const patch of output.split(/(?<=\n)(?=diff --git )/)) {
    if (!patch.startsWith("diff --git ")) continue

    const file = parseFile(patch)
    const first = files.get(file.file)

    // Git shows a change of a file's type, as to a symlink, as its deletion and then its addition.
    files.set(file.file, first ? changedType(first, file) : file)
    await pace()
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
  // Counted by line feeds, without a list of the lines: a patch can be very long.
  const body = start === -1 ? "" : patch.slice(start)
  const added = header.some((line) => line.startsWith("new file mode "))
  const deleted = header.some((line) => line.startsWith("deleted file mode "))

  return {
    file: filePath(header, deleted),
    patch,
    additions: body.match(/\n\+/g)?.length ?? 0,
    deletions: body.match(/\n-/g)?.length ?? 0,
    status: added ? "added" : deleted ? "deleted" : "modified",
  }
}

/** One modification out of a deletion and an addition of the same path, so it is one row. */
function changedType(before: ChangedFile, after: ChangedFile): ChangedFile {
  return {
    file: after.file,
    patch: before.patch + after.patch,
    additions: after.additions,
    deletions: before.deletions,
    status: "modified",
  }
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
