/**
 * What `ui.diffView` needs from the plugin. It is a scroll area with no height of its own, so the height of a patch is
 * worked out here, and a document made from a patch lasts only until the app has made so many newer ones.
 */
import { SLICE_MS, type ChangedFile } from "./model"

/**
 * Measured in OpenCode 2.6.7 with its default font and size. A height that comes out short leaves the diff scrolling in
 * itself; one that comes out long leaves a gap under it.
 */
const LINE_HEIGHT = 24
const CHAR_WIDTH = 7.8
/** A line that says how many unchanged lines are left out. */
const SEPARATOR_HEIGHT = 32
/** The header the app draws over each file. The row already says what it says, so it is cut off. */
export const HEADER_HEIGHT = 33
/** The app's sentence for a rename or a binary file. */
const SENTENCE_HEIGHT = 40
/** Where a line's text starts, for line numbers of up to two digits, and what one more digit adds. */
const TEXT_START = 95
const DIGIT_WIDTH = 8
const RIGHT_PADDING = 8

/** What `Diff.FromPatch` takes at most. */
const MAX_PATCH_BYTES = 2 * 1024 * 1024
const MAX_FILE_LINES = 10_000

/**
 * How many of a plugin's newest documents the app keeps. An older one is closed by the app, and `Close()` on another
 * makes no room for it.
 */
const KEPT = 64
/** How many diffs may be drawn at once. It must stay under `KEPT`. */
export const MAX_DRAWN = 48
/**
 * A view of a document just made can stay blank until the tree is built once more. That build also makes the documents
 * that were left for it.
 */
const REDRAW_SECONDS = 0.05

/**
 * What a patch is drawn as, read from its hunk headers alone, and how tall it is if no line wraps. It stands for a file
 * until the file comes near the view.
 */
export type Summary = { readonly height: number; readonly textStart: number } | "empty" | "tooLarge" | "sentence"

const summaries = new WeakMap<ChangedFile, Summary>()

export function summarize(file: ChangedFile): Summary {
  let found = summaries.get(file)

  if (found === undefined) {
    found = readHeaders(file)
    summaries.set(file, found)
  }

  return found
}

function readHeaders(file: ChangedFile): Summary {
  const { patch } = file

  if (patch.length > MAX_PATCH_BYTES) return "tooLarge"

  let lines = file.deletions
  let extra = 0
  let last = 0
  let next = 1
  let drawn = false

  for (const found of patch.matchAll(/^(?:(diff --git )|@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@)/gm)) {
    if (found[1]) {
      // A change of a file's type is two diffs of one path, and the second has a header of its own.
      if (drawn) extra += HEADER_HEIGHT
      next = 1
      continue
    }

    const start = Number(found[4])
    const count = Number(found[5] ?? 1)

    if (start > next) extra += SEPARATOR_HEIGHT
    next = start + count
    lines += count
    last = Math.max(last, Number(found[2]) + Number(found[3] ?? 1), start + count)
    drawn = true
  }

  // A rename or a mode change without edits, or a binary file.
  if (!drawn) return /^(rename from |Binary files |old mode )/m.test(patch) ? "sentence" : "empty"
  if (lines > MAX_FILE_LINES) return "tooLarge"

  return { height: lines * LINE_HEIGHT + extra, textStart: TEXT_START + DIGIT_WIDTH * Math.max(0, String(last).length - 2) }
}

/** The rows a line takes, up to `most`: the app wraps at spaces, and does not break a longer word. */
function wrappedRows(text: string, columns: number, most: number): number {
  if (text.length <= columns) return 1
  // It takes at least this many; a minified file's line is not walked word by word.
  if (text.length > columns * most) return most

  let rows = 1
  let used = 0

  for (const word of text.replaceAll("\t", "    ").split(/(?<= )/)) {
    if (used > 0 && used + word.trimEnd().length > columns) {
      rows += 1
      used = 0
    }

    used += word.length
  }

  return rows
}

const measures = new WeakMap<ChangedFile, { width: number; limit: number; height: number }>()

/**
 * How tall a file's patch is drawn in a view of this width, without its first header and no taller than `limit`. It reads
 * only as many lines as that takes.
 */
export function measureDiff(file: ChangedFile, width: number, limit: number): number {
  const found = measures.get(file)

  if (found?.width === width && found.limit === limit) return found.height

  const height = measure(file, width, limit)

  measures.set(file, { width, limit, height })

  return height
}

/** The height `measureDiff` found for this view before, if it did. */
export function measuredHeight(file: ChangedFile, width: number, limit: number): number | undefined {
  const found = measures.get(file)

  return found?.width === width && found.limit === limit ? found.height : undefined
}

function measure(file: ChangedFile, width: number, limit: number): number {
  const summary = summarize(file)

  if (typeof summary === "string") return SENTENCE_HEIGHT

  const { patch } = file
  const columns = Math.max(20, Math.floor((width - summary.textStart - RIGHT_PADDING) / CHAR_WIDTH))
  const most = Math.ceil(limit / LINE_HEIGHT)
  let height = 0
  let inHunk = false
  let drawn = false
  /** The first line of the new side that is not drawn yet. */
  let next = 1

  for (let from = 0; from < patch.length && height < limit; ) {
    const feed = patch.indexOf("\n", from)
    const to = feed === -1 ? patch.length : feed
    const first = patch[from]

    if (inHunk && (first === " " || first === "+" || first === "-")) {
      height += LINE_HEIGHT * wrappedRows(patch.slice(from + 1, to), columns, most)
    } else if (inHunk && first === "\\") {
      height += LINE_HEIGHT
    } else if (first === "@") {
      const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(patch.slice(from, to))

      if (hunk) {
        const start = Number(hunk[1])

        if (start > next) height += SEPARATOR_HEIGHT
        next = start + Number(hunk[2] ?? 1)
        inHunk = drawn = true
      }
    } else if (patch.startsWith("diff --git ", from)) {
      if (drawn) height += HEADER_HEIGHT
      inHunk = false
      next = 1
    }

    from = to + 1
  }

  return Math.min(height, limit)
}

export function createDocuments(diff: DiffService, redraw: () => void) {
  // By patch: the document and the number of its making. A patch the app refused has no document.
  const made = new Map<string, { document: DiffDocument | null; serial: number }>()
  let count = 0
  let pending: TaskHandle | undefined

  return {
    /** Changes when a document is made, which may close another: a tree that drew it has to be built again. */
    version: () => count,

    /**
     * Documents of these patches, at most `MAX_DRAWN`, all of them open at once; null for a refused one. Making them
     * takes time, so those past a slice of it are missing until the next build, in the order given.
     */
    open(patches: readonly string[]): ReadonlyMap<string, DiffDocument | null | undefined> {
      const missing = new Set(patches.filter((patch) => !made.has(patch)))

      // Making the missing ones must not close one of the others, so those that it would close are made again too.
      for (let size = -1; size !== missing.size; ) {
        size = missing.size

        for (const patch of patches) {
          const found = made.get(patch)

          if (found?.document && count + missing.size - found.serial >= KEPT) missing.add(patch)
        }
      }

      const started = Date.now()

      for (const patch of missing) {
        if (Date.now() - started > SLICE_MS) break

        let document: DiffDocument | null = null

        count += 1

        try {
          document = diff.FromPatch(patch)
        } catch (error) {
          console.warn(error)
        }

        made.set(patch, { document, serial: count })
      }

      if (missing.size > 0) {
        pending ??= task.delay(REDRAW_SECONDS, () => {
          pending = undefined
          redraw()
        })
      }

      for (const [patch, found] of made) {
        if (found.document && count - found.serial >= KEPT) made.delete(patch)
      }

      return new Map(patches.map((patch) => [patch, made.get(patch)?.document]))
    },
  }
}

export type Documents = ReturnType<typeof createDocuments>
