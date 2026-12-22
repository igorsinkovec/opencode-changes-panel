import { For, Show } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import type { Commit } from "./commits"
import type { definition } from "./definition"

/** Something read from the workspace: neither field is set while it loads. */
export interface Loaded<T> {
  readonly value?: T
  readonly failed?: true
  /** It failed because there is too much of it to read. */
  readonly tooLarge?: true
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
]

function age(time: number, locale: string): string {
  const seconds = Math.max(0, Date.now() / 1000 - time)
  const [unit, size] = UNITS.find(([, size]) => seconds >= size) ?? UNITS[UNITS.length - 1]!

  return new Intl.RelativeTimeFormat(locale, { numeric: "always", style: "narrow" }).format(-Math.floor(seconds / size), unit)
}

/** The column's Commits section: all changes, then the commits. Messages and names come from the repository, shown as text. */
export function CommitList(props: {
  commits: Loaded<readonly Commit[]>
  /** The hash of the commit the panel shows; none means all changes. */
  selected?: string
  open: boolean
  onToggle(): void
  onSelect(commit: Commit | undefined): void
  /** The pointer came over the list. */
  onPoint(): void
}) {
  const ctx = usePlugin<typeof definition>()

  const note = () => {
    if (props.commits.failed) return ctx.t("commits.failed")
    if (!props.commits.value) return ctx.t("panel.loading")

    return props.commits.value.length === 0 ? ctx.t("commits.empty") : undefined
  }

  return (
    <>
      <button type="button" class="viewed-section" aria-expanded={props.open} onClick={props.onToggle}>
        <ctx.ui.Icon name={props.open ? "chevron-down" : "chevron-right"} size="small" />
        <span>{ctx.t("commits.title")}</span>
        <span class="viewed-section-count">{props.commits.value?.length}</span>
      </button>
      <Show when={props.open}>
        <div class="viewed-commits" onPointerEnter={props.onPoint}>
          <button type="button" class="viewed-commit" aria-current={!props.selected} onClick={() => props.onSelect(undefined)}>
            <span>{ctx.t("commits.all")}</span>
          </button>
          <For each={props.commits.value}>
            {(commit) => (
              <button
                type="button"
                class="viewed-commit"
                aria-current={props.selected === commit.hash}
                title={commit.subject}
                onClick={() => props.onSelect(commit)}
              >
                <span>{commit.subject}</span>
                <span class="viewed-commit-meta">
                  <span class="viewed-hash">{commit.short}</span> · {commit.author} · {age(commit.time, ctx.locale.locale())}
                </span>
              </button>
            )}
          </For>
          <Show when={note()}>{(text) => <div class="viewed-note">{text()}</div>}</Show>
        </div>
      </Show>
    </>
  )
}
