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

const PARSED = new Map<string, FileDiffMetadata | undefined>()

/** The first file of a patch, parsed once per patch text so reopening a row costs nothing. */
export function parsePatch(patch: string): FileDiffMetadata | undefined {
  const cached = PARSED.get(patch)

  if (cached !== undefined || PARSED.has(patch)) return cached

  if (PARSED.size > 200) PARSED.clear()

  const file = parsePatchFiles(patch)[0]?.files[0]

  if (file) {
    const language = file.lang ?? getFiletypeFromFileName(file.name)

    if (!bundledLanguageIds.has(language)) setLanguageOverride(file, "text")
  }

  PARSED.set(patch, file)

  return file
}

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

  return <div class="reviewed-diff" ref={host} />
}
