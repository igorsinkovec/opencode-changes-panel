import {
  DEFAULT_THEMES,
  FileDiff,
  getFiletypeFromFileName,
  parsePatchFiles,
  processFile,
  setLanguageOverride,
  trimPatchContext,
  type FileDiffMetadata,
} from "@pierre/diffs"
import { createEffect, createMemo, onCleanup, untrack } from "solid-js"
import { bundledLanguageIds } from "../langs"
import { perPatch } from "./patch-cache"

/** The unchanged lines left around each change; the rest of a whole-file patch is folded. */
const CONTEXT_LINES = 3

/** A language outside the bundled set is drawn as plain text. */
function withKnownLanguage(file: FileDiffMetadata): FileDiffMetadata {
  const language = file.lang ?? getFiletypeFromFileName(file.name)

  return bundledLanguageIds.has(language) ? file : setLanguageOverride(file, "text")
}

/** The first file of a patch, parsed once per patch text so reopening a row costs nothing. */
export const parsePatch = perPatch((patch): FileDiffMetadata | undefined => {
  const file = parsePatchFiles(patch)[0]?.files[0]

  return file && withKnownLanguage(file)
})

/**
 * Whether a patch is one hunk from the first line on, as the host sends it when it includes the whole file. Its two
 * versions can then be read back from it.
 */
function isWholeFile(patch: string): boolean {
  return patch.match(/^@@ /gm)?.length === 1 && /^@@ -1(,\d+)? \+1(,\d+)? @@/m.test(patch)
}

/** The patch with only the lines around its changes. */
const trimmedPatch = perPatch((patch) => {
  // The library's trimming keeps every line before this marker when the last line of the file is unchanged.
  const unmarked = patch.replace(/(\n [^\n]*\n)\\ No newline at end of file\n*$/, "$1")

  return trimPatchContext(unmarked, CONTEXT_LINES)
})

/**
 * The old and new file, read back from a whole-file patch. The folded lines are not drawn until a fold is expanded, but
 * the trimmed patch no longer holds them, so the library takes them from here.
 */
function fileVersions(patch: string): { before: string; after: string } {
  let before = ""
  let after = ""
  let previous = ""

  for (const line of patch.slice(patch.search(/^@@ /m)).split(/(?<=\n)/).slice(1)) {
    const sign = line[0]

    if (sign === " " || sign === "-") before += line.slice(1)
    if (sign === " " || sign === "+") after += line.slice(1)

    if (sign === "\\") {
      if (previous === " " || previous === "-") before = before.replace(/\n$/, "")
      if (previous === " " || previous === "+") after = after.replace(/\n$/, "")
    }

    previous = sign ?? ""
  }

  return { before, after }
}

/**
 * The diff as drawn: unchanged regions folded. A whole-file patch is parsed with both versions, so its folded regions
 * can be expanded; a patch that already lacks them keeps the library's plain separators.
 */
const foldedPatch = perPatch((patch): FileDiffMetadata | undefined => {
  const parsed = parsePatch(patch)

  if (!parsed || !isWholeFile(patch)) return parsed

  const { before, after } = fileVersions(patch)
  const file = processFile(trimmedPatch(patch), {
    oldFile: { name: parsed.prevName ?? parsed.name, contents: before },
    newFile: { name: parsed.name, contents: after },
  })

  return file ? withKnownLanguage(file) : parsed
})

/**
 * Whether the parser can find a previous name in a patch: git says so with a similarity line, a plain patch with two
 * different names in its header.
 */
function mayBeRename(patch: string): boolean {
  if (/^similarity index /m.test(patch)) return true
  if (/^diff --git /m.test(patch)) return false

  const from = /^---\s+([^\t\r\n]+)/m.exec(patch)?.[1]
  const to = /^\+\+\+\s+([^\t\r\n]+)/m.exec(patch)?.[1]

  return from !== to && from !== "/dev/null" && to !== "/dev/null"
}

/** The name a renamed file had before. Only a rename's patch is parsed for it. */
export const previousName = perPatch((patch) => (mayBeRename(patch) ? parsePatch(patch)?.prevName : undefined))

/** The lines of a patch's hunks. The unchanged lines folded between them are not drawn, so they do not count. */
export function patchLineCount(patch: string): number {
  return parsePatch(patch)?.hunks.reduce((count, hunk) => count + hunk.unifiedLineCount, 0) ?? 0
}

/** The library's default line height. */
const LINE_HEIGHT = 20

const patchRows = perPatch((patch) => patch.split("\n").length)
const foldedRows = perPatch((patch) => trimmedPatch(patch).split("\n").length)

/** About how tall a patch will be drawn, without parsing it; undefined when it is probably above the size limit. */
export function estimatedHeight(patch: string, maxLines: number): number | undefined {
  return patchRows(patch) > maxLines ? undefined : foldedRows(patch) * LINE_HEIGHT
}

/** One file's diff, drawn with the library the app's own Changes panel uses. */
export function Diff(props: { patch: string; maxLines: number; themeType: "light" | "dark" }) {
  let host!: HTMLDivElement
  let instance: FileDiff | undefined

  // An update to the change set must not redraw a diff whose patch text is the same.
  const patch = createMemo(() => props.patch)

  createEffect(() => {
    const file = foldedPatch(patch())

    instance?.cleanUp()
    instance = undefined
    host.replaceChildren()

    if (!file) return

    // Holds the room until the library has drawn, which waits for the highlighter the first time.
    host.style.minHeight = `${estimatedHeight(patch(), props.maxLines) ?? 0}px`
    instance = new FileDiff({
      theme: DEFAULT_THEMES,
      themeType: untrack(() => props.themeType),
      diffStyle: "unified",
      disableFileHeader: true,
      overflow: "scroll",
      onPostRender: () => {
        host.style.minHeight = ""
      },
    })
    instance.render({ fileDiff: file, containerWrapper: host })
  })

  // A theme change restyles the drawn diff; drawing it again would fold what was expanded.
  createEffect(() => {
    const themeType = props.themeType

    instance?.setThemeType(themeType)
  })

  onCleanup(() => instance?.cleanUp())

  return <div class="viewed-diff" ref={host} />
}
