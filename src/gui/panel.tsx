import { For, Show, createEffect, createSignal, onCleanup } from "solid-js"
import { usePlugin, type PanelProps } from "@opencode/plugin/gui"
import { Changes } from "@opencode/plugin/gui/review"
import type { definition } from "./definition"
import { Diff, parsePatch, patchLineCount } from "./diff"
import { FileRow, type FileActions } from "./row"
import { pickFiles, patchHash, type ChangedFile } from "./state"

/** Above this many lines a diff is not drawn in the panel; the built-in Changes view shows it instead. */
const MAX_RENDERED_LINES = 1200

const EDITORS = ["Visual Studio Code", "Cursor", "Zed"]

export function ReviewedFilesPanel(props: Pick<PanelProps, "session" | "screen">) {
  const ctx = usePlugin<typeof definition>()
  const changes = ctx.use(Changes)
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

    return live ? pickFiles(live, props.session) : []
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

    const stopTree = live.watch(props.screen, "tree")
    const stopDetails = live.watch(props.screen, "details")

    onCleanup(() => {
      stopTree()
      stopDetails()
    })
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
    <div class="viewed">
      <div class="viewed-toolbar">
        <span>{ctx.t("panel.progress", { viewed: viewedCount(), count: files().length })}</span>
      </div>
      <Show
        when={files().length > 0}
        fallback={<div class="viewed-note">{ctx.t(active()?.ready(props.session) ? "panel.empty" : "panel.loading")}</div>}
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
                    <div class="viewed-note">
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
