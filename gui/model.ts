export interface ChangedFile {
  readonly file: string
  readonly patch: string
  readonly additions: number
  readonly deletions: number
  readonly status: "added" | "deleted" | "modified"
  /** The server's mark for a folder it did not list whole. */
  readonly more?: true
}

/** Something read from the server or the workspace: neither field is set while it loads. */
export interface Loaded<T> {
  readonly value?: T
  readonly failed?: true
  /** It failed because there is too much of it to read. */
  readonly tooLarge?: true
}

/** The unchanged lines around each change in a patch, the same for every source, so a mark's hash is too. */
export const CONTEXT_LINES = 3

/** The list's entry for what is not committed. It cannot be taken for a commit's hash. */
export const UNCOMMITTED = "uncommitted"

/**
 * The key of a file's viewed mark. The marks of a single commit, and of the uncommitted changes, are apart from those of
 * all changes.
 */
export function markKey(path: string, scope?: string): string {
  return scope ? `${scope}\n${path}` : path
}

/**
 * The app stops a plugin that runs longer than 250 ms without awaiting, and then the panel draws nothing. Work that grows
 * with the size of the changes awaits this in its loop, which pauses it once a slice of that time is used.
 */
export function pacer(pause: () => Promise<unknown>): () => Promise<void> {
  let since = Date.now()

  return async () => {
    if (Date.now() - since < SLICE_MS) return

    await pause()
    since = Date.now()
  }
}

/** How long such work runs before it pauses. */
export const SLICE_MS = 30
/** How much of a patch is hashed between two looks at the clock. */
const HASH_CHUNK = 16_384

const hashes = new WeakMap<ChangedFile, string>()

function hashOn(hash: number, text: string, from: number, to: number): number {
  for (let i = from; i < to; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash
}

const HASH_SEED = 0x811c9dc5

/** A short, stable hash of a patch: the reviewed mark is tied to the exact diff that was reviewed. */
export function patchHash(file: ChangedFile): string {
  let found = hashes.get(file)

  if (found === undefined) {
    found = (hashOn(HASH_SEED, file.patch, 0, file.patch.length) >>> 0).toString(36)
    hashes.set(file, found)
  }

  return found
}

/** Works out `patchHash` ahead of its use, pausing on the way, also inside one long patch. */
export async function hashPatch(file: ChangedFile, pace: () => Promise<void>): Promise<void> {
  if (hashes.has(file)) return

  let hash = HASH_SEED

  for (let from = 0; from < file.patch.length; from += HASH_CHUNK) {
    hash = hashOn(hash, file.patch, from, Math.min(from + HASH_CHUNK, file.patch.length))
    await pace()
  }

  hashes.set(file, (hash >>> 0).toString(36))
}

export function splitPath(path: string): { dir: string; name: string } {
  const cut = path.lastIndexOf("/")

  return cut === -1 ? { dir: "", name: path } : { dir: path.slice(0, cut + 1), name: path.slice(cut + 1) }
}

/** The path a renamed file had before, as its patch's header tells it. */
export function previousPath(file: ChangedFile): string | undefined {
  const hunk = file.patch.indexOf("\n@@ ")
  const header = hunk === -1 ? file.patch : file.patch.slice(0, hunk)
  const renamed = /^rename from (.+)$/m.exec(header)?.[1]

  if (renamed) return unquote(renamed)
  // Git says a rename with the lines above; only a plain patch says it with two names.
  if (header.startsWith("diff --git ") || header.includes("\ndiff --git ")) return undefined

  const from = /^--- ([^\t\r\n]+)/m.exec(header)?.[1]
  const to = /^\+\+\+ ([^\t\r\n]+)/m.exec(header)?.[1]

  if (!from || !to || from === to || from === "/dev/null" || to === "/dev/null") return undefined

  return unquote(from)
}

/** Git puts a path with a quote, a backslash or a control character in quotes, with C escapes. */
export function unquote(path: string): string {
  if (!path.startsWith('"')) return path

  const escapes: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" }

  return path
    .slice(1, -1)
    .replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
      code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : (escapes[code] ?? code),
    )
}
