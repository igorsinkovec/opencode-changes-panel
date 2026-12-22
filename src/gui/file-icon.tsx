import { usePlugin } from "@opencode/plugin/gui"
import type { definition } from "./definition"

const PAGES = new Set(["html", "htm"])
const IMAGES = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "svg"])
const PROSE = new Set(["md", "mdx", "markdown", "txt", "rst", "adoc", "pdf", "license"])

/** A few generic kinds from the app's own icons; code and config files, and any file not listed, share one. */
export function FileIcon(props: { name: string }) {
  const ctx = usePlugin<typeof definition>()
  const icon = () => {
    // A name without a dot, such as LICENSE, is its own kind.
    const kind = props.name.toLowerCase().slice(props.name.lastIndexOf(".") + 1)

    if (PAGES.has(kind)) return "globe"
    if (IMAGES.has(kind)) return "outline-photo"
    if (PROSE.has(kind)) return "file-document"

    return "code"
  }

  return <ctx.ui.Icon name={icon()} size="small" class="viewed-icon" />
}
