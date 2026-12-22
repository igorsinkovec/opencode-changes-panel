import { Show } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import type { UiMenuItem } from "@opencode/plugin/gui"
import type { definition } from "./definition"
import { FileIcon } from "./file-icon"
import { splitPath } from "./state"

export interface ChangedFile {
  readonly file: string
  readonly patch: string
  readonly additions: number
  readonly deletions: number
  readonly status: "added" | "deleted" | "modified"
  /** The server sent only part of this file's diff. */
  readonly more?: true
}

export interface FileActions {
  copy(): void
  attach(): void
  open(): void
  reveal(): void
  openIn(app: string): void
  markViewed(viewed: boolean): void
}

export function FileRow(props: {
  file: ChangedFile
  viewed: boolean
  expanded: boolean
  previous?: string
  editors: readonly string[]
  actions: FileActions
  onToggle(): void
}) {
  const ctx = usePlugin<typeof definition>()
  const path = () => splitPath(props.file.file)
  const gone = () => props.file.status === "deleted"
  const before = () => (props.previous ? splitPath(props.previous) : undefined)
  const renamedFrom = () => {
    const old = before()

    return old && old.name !== path().name ? old.name : undefined
  }
  const folder = (dir: string) => dir.slice(0, -1) || "."
  const directory = () => {
    const old = before()

    if (old && old.dir !== path().dir) return `${folder(old.dir)} → ${folder(path().dir)}`

    return path().dir.slice(0, -1)
  }

  const items = (): UiMenuItem[] => {
    const list: UiMenuItem[] = [
      { label: ctx.t("action.copy"), icon: "copy", onSelect: props.actions.copy },
      {
        label: ctx.t(props.viewed ? "action.markUnread" : "action.markRead"),
        icon: props.viewed ? "outline-eye-slash" : "outline-eye",
        onSelect: () => props.actions.markViewed(!props.viewed),
      },
    ]

    if (gone()) return list

    list.push(
      { label: ctx.t("action.attach"), icon: "outline-quote", onSelect: props.actions.attach },
      { label: ctx.t("action.open"), icon: "open-file", onSelect: props.actions.open },
      ...props.editors.map((app) => ({
        label: ctx.t("action.openIn", { app }),
        icon: "square-arrow-top-right" as const,
        onSelect: () => props.actions.openIn(app),
      })),
    )

    if (ctx.desktop) list.push({ label: ctx.t("action.reveal"), icon: "folder", onSelect: props.actions.reveal })

    return list
  }

  return (
    <div
      class="viewed-row"
      data-viewed={String(props.viewed)}
      data-status={props.file.status}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest(".viewed-actions, .viewed-check") === null) props.onToggle()
      }}
    >
      <span class="viewed-chevron">
        <ctx.ui.Icon name={props.expanded ? "chevron-down" : "chevron-right"} size="large" />
      </span>
      <FileIcon name={path().name} />
      <span class="viewed-path" title={props.previous ? `${props.previous} → ${props.file.file}` : props.file.file}>
        <span class="viewed-name">
          <Show when={renamedFrom()}>{(name) => <span class="viewed-old">{name()} → </span>}</Show>
          {path().name}
        </span>
        <span class="viewed-dir">{directory()}</span>
      </span>
      <span class="viewed-counts">
        <Show when={props.file.additions > 0}>
          <span class="viewed-add">+{props.file.additions}</span>
        </Show>
        <Show when={props.file.deletions > 0}>
          <span class="viewed-del">−{props.file.deletions}</span>
        </Show>
      </span>
      <button
        type="button"
        class="viewed-check"
        role="checkbox"
        aria-checked={props.viewed}
        aria-label={ctx.t(props.viewed ? "row.viewed" : "row.unviewed")}
        onClick={() => props.actions.markViewed(!props.viewed)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" />
          <path d="m5 8.25l2 2l4-4.25" />
        </svg>
      </button>
      <div class="viewed-actions" onClick={(event) => event.stopPropagation()}>
        <span class="viewed-open">
          <Show when={!gone()}>
            <ctx.ui.Tooltip value={ctx.t("row.open")}>
              <ctx.ui.IconButton icon="outline-arrow-up-right" label={ctx.t("row.open")} size="small" onClick={props.actions.open} />
            </ctx.ui.Tooltip>
          </Show>
        </span>
        <ctx.ui.Menu label={ctx.t("row.menu")} trigger="icon" icon="outline-dots" items={items()} />
      </div>
    </div>
  )
}
