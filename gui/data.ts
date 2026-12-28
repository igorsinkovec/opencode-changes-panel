/**
 * What the panel shows of each session, read from the server and from git. Every change to it calls `changed`, which
 * redraws.
 */
import { commitFiles, listCommits, type Branches, type Commit, type Git } from "./commits"
import { summarize } from "./diffs"
import { CONTEXT_LINES, UNCOMMITTED, hashPatch, pacer, type ChangedFile, type Loaded } from "./model"

export interface SessionChanges {
  directory: string
  /** All changes: the review source's files, or the uncommitted ones when it has none. */
  files: Loaded<readonly ChangedFile[]>
  uncommitted: readonly ChangedFile[]
  /** The workspace is a git repository on this machine, so its commits can be read. */
  git: boolean
  commits: Loaded<readonly Commit[]>
  /** What the panel shows: a commit or the uncommitted changes; none means all changes. */
  scope?: Commit | typeof UNCOMMITTED
  commitFiles?: Loaded<readonly ChangedFile[]>
  /** When the commits were last read. */
  commitsReadAt: number
  // Only the latest request may answer: the session may have moved on meanwhile.
  requests: { files: number; commits: number; diff: number }
}

export interface Sources {
  directory(sessionId: string): string | undefined
  /** A GET from the window's server; rejects when the server does not answer with success. */
  get<T>(path: string): Promise<T>
  /** A path or query value, percent-encoded. */
  encode(text: string): string
  /** What the app's own review panel compares. */
  source(sessionId: string): "git" | "branch" | "turn" | "custom"
  /** The server's files are on this machine, so git can be run on them here. */
  local(): boolean
  git(directory: string): Git
  wait(seconds: number): Promise<unknown>
  changed(): void
}

/** How long a server that has just opened a folder is given to find its repository. */
const WARMUP_SECONDS = 3

/** A commit whose diff is longer than this is not read into the panel. */
const MAX_OUTPUT = 10 * 1024 * 1024

export class OutputTooLarge extends Error {}

export class RequestError extends Error {
  readonly status: number

  constructor(status: number, path: string) {
    super(`GET ${path}: ${status}`)
    this.status = status
  }
}

export function createData(sources: Sources) {
  const sessions: Record<string, SessionChanges> = {}

  const location = (directory: string) => `location%5Bdirectory%5D=${sources.encode(directory)}`
  const vcsDiff = async (directory: string, mode: "working" | "branch") =>
    (await sources.get<{ data: ChangedFile[] }>(
      `/api/vcs/diff?mode=${mode}&context=${CONTEXT_LINES}&${location(directory)}`,
    )).data

  /** The session's entry, made anew when the session is in another folder than before. */
  function entry(sessionId: string): SessionChanges | undefined {
    const directory = sources.directory(sessionId)

    if (!directory) return undefined

    let found = sessions[sessionId]

    if (!found || found.directory !== directory) {
      found = sessions[sessionId] = {
        directory,
        files: {},
        uncommitted: [],
        git: false,
        commits: {},
        commitsReadAt: 0,
        requests: { files: 0, commits: 0, diff: 0 },
      }
    }

    return found
  }

  async function readFiles(sessionId: string, directory: string) {
    const source = sources.source(sessionId)
    const working = vcsDiff(directory, "working")
    let shown: Promise<ChangedFile[]> = working

    if (source === "branch") shown = vcsDiff(directory, "branch")
    if (source === "turn") {
      shown = sources
        .get<{ data: ChangedFile[] }>(
          `/api/session/${sources.encode(sessionId)}/diff?context=${CONTEXT_LINES}`,
        )
        .then((result) => result.data)
    }

    // A source that cannot be read, or has nothing to show, falls back to the working tree.
    const [files, uncommitted] = await Promise.all([
      shown.catch((error) => {
        console.warn(error)

        return [] as ChangedFile[]
      }),
      working,
    ])

    return { files: files.length > 0 ? files : uncommitted, uncommitted }
  }

  const pause = () => sources.wait(0)

  /** Works out what a redraw needs of every file, in slices, before the panel gets the files. */
  async function prepare(files: readonly ChangedFile[]) {
    const pace = pacer(pause)

    for (const file of files) {
      summarize(file)
      await hashPatch(file, pace)
      await pace()
    }
  }

  /** Reads the session's changes again. What was read before stays until the answer is here. */
  async function load(sessionId: string) {
    const state = entry(sessionId)

    if (!state) return

    const request = ++state.requests.files
    const current = () => sessions[sessionId] === state && state.requests.files === request

    try {
      const [read, git] = await Promise.all([
        readFiles(sessionId, state.directory),
        // Git is asked, not the server: one that has just opened the folder does not know its repository yet.
        sources.local()
          ? sources
              .git(state.directory)(["rev-parse", "--is-inside-work-tree"])
              .then(
                (output) => output.trim() === "true",
                () => false,
              )
          : false,
      ])

      await prepare(read.files)
      await prepare(read.uncommitted)

      if (!current()) return

      state.files = { value: read.files }
      state.uncommitted = read.uncommitted
      state.git = git
      // Once everything is committed the entry is gone, so the panel goes back to all changes.
      if (state.scope === UNCOMMITTED && read.uncommitted.length === 0) state.scope = undefined
    } catch (error) {
      console.error(error)
      if (!current()) return

      if (!state.files.value) state.files = { failed: true }
    }

    sources.changed()
  }

  /** The server refuses a base with a 503 when several branches could be it, or none is checked out. */
  async function findBase(directory: string): Promise<Branches["base"]> {
    try {
      return (await sources.get<{ data: Branches["base"] | null }>(`/api/vcs/base?${location(directory)}`)).data ?? undefined
    } catch (error) {
      if (!(error instanceof RequestError) || error.status !== 503) throw error

      console.warn(error)

      return undefined
    }
  }

  /** The workspace's branch names. A server without a provider for a git folder has not found it yet. */
  async function branches(directory: string) {
    const read = async () =>
      (await sources.get<{ data: { provider?: string; branch?: Omit<Branches, "base"> } }>(
        `/api/vcs?${location(directory)}`,
      )).data
    let vcs = await read()

    if (!vcs.provider) {
      await sources.wait(WARMUP_SECONDS)
      vcs = await read()
    }

    return vcs.branch
  }

  async function loadCommits(sessionId: string) {
    const state = entry(sessionId)

    if (!state?.git) return

    const request = ++state.requests.commits
    const current = () => sessions[sessionId] === state && state.requests.commits === request

    state.commitsReadAt = Date.now()

    try {
      const names = await branches(state.directory)
      const base = await findBase(state.directory)
      const value = await listCommits(sources.git(state.directory), { ...names, base })

      if (!current()) return

      state.commits = { value }
    } catch (error) {
      console.error(error)
      if (!current()) return

      // A list already read stays; the next reload may succeed.
      if (!state.commits.value) state.commits = { failed: true }
    }

    sources.changed()
  }

  async function show(sessionId: string, picked: Commit | typeof UNCOMMITTED | undefined) {
    const state = entry(sessionId)

    if (!state) return

    const request = ++state.requests.diff

    state.scope = picked
    state.commitFiles = undefined
    sources.changed()

    if (!picked || picked === UNCOMMITTED) return

    const current = () => sessions[sessionId] === state && state.requests.diff === request

    try {
      const git = sources.git(state.directory)
      const value = await commitFiles(async (args) => {
        const output = await git(args)

        if (output.length > MAX_OUTPUT) throw new OutputTooLarge(`${output.length} characters`)

        return output
      }, picked.hash, pause)

      await prepare(value)

      if (!current()) return

      state.commitFiles = { value }
    } catch (error) {
      console.error(error)
      if (!current()) return

      state.commitFiles = error instanceof OutputTooLarge ? { failed: true, tooLarge: true } : { failed: true }
    }

    sources.changed()
  }

  return { entry, peek: (sessionId: string) => sessions[sessionId], load, loadCommits, show }
}

export type Data = ReturnType<typeof createData>
