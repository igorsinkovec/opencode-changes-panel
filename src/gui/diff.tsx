import {
  DEFAULT_THEMES,
  FileDiff,
  getFiletypeFromFileName,
  parsePatchFiles,
  setLanguageOverride,
  type FileDiffMetadata,
} from "@pierre/diffs"
import { createEffect, onCleanup } from "solid-js"
import { bundledLanguageIds } from "../langs"
import { perPatch } from "./patch-cache"

/** The first file of a patch, parsed once per patch text so reopening a row costs nothing. */
export const parsePatch = perPatch((patch): FileDiffMetadata | undefined => {
  const file = parsePatchFiles(patch)[0]?.files[0]

  if (file) {
    const language = file.lang ?? getFiletypeFromFileName(file.name)

    if (!bundledLanguageIds.has(language)) setLanguageOverride(file, "text")
  }

  return file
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

export function patchLineCount(patch: string): number {
  return parsePatch(patch)?.unifiedLineCount ?? 0
}

/** One file's diff, drawn with the library the app's own Changes panel uses. */
export function Diff(props: { patch: string; themeType: "light" | "dark" }) {
  let host!: HTMLDivElement
  let instance: FileDiff | undefined

  createEffect(() => {
    const file = parsePatch(props.patch)
    const themeType = props.themeType

    instance?.cleanUp()
    instance = undefined
    host.replaceChildren()

    if (!file) return

    instance = new FileDiff({
      theme: DEFAULT_THEMES,
      themeType,
      disableFileHeader: true,
      overflow: "scroll",
    })
    instance.render({ fileDiff: file, containerWrapper: host })
  })

  onCleanup(() => instance?.cleanUp())

  return <div class="viewed-diff" ref={host} />
}
