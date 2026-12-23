import type { SessionRef } from "@opencode/plugin/gui"
import type { Changes } from "@opencode/plugin/gui/review"
import { perPatch, trimPatchCaches } from "./patch-cache"

export interface ChangedFile {
  readonly file: string
  readonly patch: string
  /** Git's own text, where `patch` is put together for drawing. */
  readonly source?: string
  readonly additions: number
  readonly deletions: number
  readonly status: "added" | "deleted" | "modified"
  /** The server sent only part of this file's diff. */
  readonly more?: true
}

/**
 * The files to review: the Changes panel's current review mode, and the workspace's uncommitted changes when that mode
 * has nothing to show. A workspace whose session recorded no edits still has its working tree to review.
 */
export function pickFiles(changes: Changes, session: SessionRef): readonly ChangedFile[] {
  const diffs = changes.diffs(session)

  const files = (diffs.length > 0 ? diffs : (changes.details(session) ?? [])) as readonly ChangedFile[]

  trimPatchCaches(files)

  return files
}

/** The list's entry for what is not committed. It cannot be taken for a commit's hash. */
export const UNCOMMITTED = "uncommitted"

/** The workspace's uncommitted changes, whatever the review mode shows. */
export function uncommittedFiles(changes: Changes, session: SessionRef): readonly ChangedFile[] {
  const files = (changes.details(session) ?? []) as readonly ChangedFile[]

  trimPatchCaches(files)

  return files
}

/**
 * The key of a file's viewed mark. The marks of a single commit, and of the uncommitted changes, are apart from those of
 * all changes.
 */
export function markKey(path: string, scope?: string): string {
  return scope ? `${scope}\n${path}` : path
}

/** A short, stable hash of a patch: the reviewed mark is tied to the exact diff that was reviewed. */
export const patchHash = perPatch((patch) => {
  let hash = 0x811c9dc5

  for (let i = 0; i < patch.length; i += 1) {
    hash ^= patch.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }

  return (hash >>> 0).toString(36)
})

export function splitPath(path: string): { dir: string; name: string } {
  const cut = path.lastIndexOf("/")

  return cut === -1 ? { dir: "", name: path } : { dir: path.slice(0, cut + 1), name: path.slice(cut + 1) }
}
