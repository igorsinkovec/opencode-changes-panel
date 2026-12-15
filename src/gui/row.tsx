import { Show } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import type { UiMenuItem } from "@opencode/plugin/gui"
import type { definition } from "./definition"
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

const BADGE = { added: "A", deleted: "D", modified: "M" } as const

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
      class="reviewed-row"
      data-viewed={String(props.viewed)}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest(".reviewed-actions, .reviewed-check") === null) props.onToggle()
      }}
    >
      <input
        class="reviewed-check"
        type="checkbox"
        checked={props.viewed}
        aria-label={ctx.t(props.viewed ? "row.viewed" : "row.unviewed")}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => props.actions.markViewed(event.currentTarget.checked)}
      />
      <span class="reviewed-status" data-status={props.file.status}>
        {BADGE[props.file.status]}
      </span>
      <span class="reviewed-path" title={props.file.file}>
        <Show when={props.previous}>
          {(previous) => (
            <>
              <span class="reviewed-dir">{splitPath(previous()).dir}</span>
              <span class="reviewed-dir">{splitPath(previous()).name}</span>
              <span class="reviewed-dir"> → </span>
            </>
          )}
        </Show>
        <span class="reviewed-dir">{path().dir}</span>
        <span class="reviewed-name">{path().name}</span>
      </span>
      <span class="reviewed-counts">
        <span class="reviewed-add">+{props.file.additions}</span> <span class="reviewed-del">−{props.file.deletions}</span>
      </span>
      <div class="reviewed-actions" onClick={(event) => event.stopPropagation()}>
        <Show when={!gone()}>
          <ctx.ui.Tooltip value={ctx.t("row.open")}>
            <ctx.ui.IconButton icon="open-file" label={ctx.t("row.open")} size="small" onClick={props.actions.open} />
          </ctx.ui.Tooltip>
        </Show>
        <ctx.ui.Menu label={ctx.t("row.menu")} trigger="icon" icon="outline-dots" items={items()} />
      </div>
    </div>
  )
}
