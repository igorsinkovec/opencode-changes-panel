import { Changes } from "@opencode/plugin/gui/review"
import { For, Show, createEffect, createSignal, onCleanup } from "solid-js"
import { usePlugin, type PanelProps } from "@opencode/plugin/gui"
import type { definition } from "./definition"
import { Diff, parsePatch, patchLineCount } from "./diff"
import { FileRow, type ChangedFile, type FileActions } from "./row"
import { patchHash } from "./state"

/** Above this many lines a diff is not drawn in the panel; the built-in Changes view shows it instead. */
const MAX_RENDERED_LINES = 1200

const EDITORS = ["Visual Studio Code", "Cursor", "Zed"]

export function ChangesPanel(props: Pick<PanelProps, "session" | "screen">) {
  const ctx = usePlugin<typeof definition>()
  const changes = ctx.use(Changes)
  const [mode, setMode] = createSignal<"all" | "uncommitted">("all")
  const [expanded, setExpanded] = createSignal<string>()
  const [editors, setEditors] = createSignal<readonly string[]>([])

  const active = () => {
    const live = changes()

    return live.status === "active" ? live.value : undefined
  }

  const store = () => ctx.stores.viewed(props.session)
  const viewedMap = () => store().value ?? {}

  const files = (): readonly ChangedFile[] => {
    const live = active()

    if (!live) return []

    const list = mode() === "uncommitted" ? (live.details(props.session) ?? []) : live.diffs(props.session)

    return list as readonly ChangedFile[]
  }

  const isViewed = (file: ChangedFile) => viewedMap()[file.file] === patchHash(file.patch)
  const viewedCount = () => files().filter(isViewed).length

  const markViewed = (file: ChangedFile, viewed: boolean) => {
    store().update((draft) => {
      if (viewed) draft[file.file] = patchHash(file.patch)
      else delete draft[file.file]
    })
  }

  createEffect(() => {
    const live = active()

    if (!live) return

    onCleanup(live.watch(props.screen, mode() === "uncommitted" ? "details" : "tree"))
  })

  createEffect(() => {
    const desktop = ctx.desktop

    if (!desktop) return

    void Promise.all(EDITORS.map(async (app) => ((await desktop.installed(app)) ? app : undefined))).then((list) =>
      setEditors(list.filter((app): app is string => Boolean(app))),
    )
  })

  const absolute = (path: string) => `${props.screen.file.root}/${path}`

  const openFile = (path: string) => {
    if (ctx.links.open({ href: path, session: props.session, exact: true, base: props.screen.file.root })) return

    void ctx.desktop?.launch(absolute(path))
  }

  const actions = (file: ChangedFile): FileActions => ({
    copy: () => void ctx.system.copy(file.patch),
    attach: () => props.screen.composer.attach({ type: "file", path: file.file, commentID: crypto.randomUUID() }),
    open: () => openFile(file.file),
    reveal: () => void ctx.desktop?.reveal(absolute(file.file)),
    openIn: (app) => void ctx.desktop?.launch(absolute(file.file), app),
    markViewed: (viewed) => markViewed(file, viewed),
  })

  const themeType = () => (ctx.appearance.mode() === "dark" ? "dark" : "light")

  const note = (file: ChangedFile) =>
    file.more ? ctx.t("panel.truncated") : ctx.t("panel.large", { count: patchLineCount(file.patch) })

  return (
    <div class="reviewed">
      <div class="reviewed-toolbar">
        <span>{ctx.t("panel.progress", { viewed: viewedCount(), count: files().length })}</span>
        <div class="reviewed-toolbar-spacer" />
        <ctx.ui.Menu
          label={ctx.t(mode() === "all" ? "panel.all" : "panel.uncommitted")}
          trigger="button"
          items={[
            { label: ctx.t("panel.all"), onSelect: () => setMode("all") },
            { label: ctx.t("panel.uncommitted"), onSelect: () => setMode("uncommitted") },
          ]}
        />
      </div>
      <Show
        when={files().length > 0}
        fallback={
          <div class="reviewed-note">{ctx.t(active()?.ready(props.session) ? "panel.empty" : "panel.loading")}</div>
        }
      >
        <For each={files()}>
          {(file) => (
            <>
              <FileRow
                file={file}
                viewed={isViewed(file)}
                expanded={expanded() === file.file}
                previous={parsePatch(file.patch)?.prevName}
                editors={editors()}
                actions={actions(file)}
                onToggle={() => setExpanded(expanded() === file.file ? undefined : file.file)}
              />
              <Show when={expanded() === file.file}>
                <Show
                  when={!file.more && patchLineCount(file.patch) <= MAX_RENDERED_LINES}
                  fallback={
                    <div class="reviewed-note">
                      {note(file)}{" "}
                      <ctx.ui.Button
                        variant="ghost"
                        size="small"
                        onClick={() => active()?.focus(props.session, file.file)}
                      >
                        {ctx.t("panel.show")}
                      </ctx.ui.Button>
                    </div>
                  }
                >
                  <Diff patch={file.patch} themeType={themeType()} />
                </Show>
              </Show>
            </>
          )}
        </For>
      </Show>
    </div>
  )
}
