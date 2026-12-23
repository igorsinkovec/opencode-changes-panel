import { For, Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import { usePlugin, type PanelProps } from "@opencode/plugin/gui"
import { Changes } from "@opencode/plugin/gui/review"
import type { definition } from "./definition"
import { Diff, estimatedHeight, patchLineCount, previousName } from "./diff"
import { NearView } from "./near-view"
import { FileRow, type FileActions } from "./row"
import { pickFiles, patchHash, type ChangedFile } from "./state"

/** Above this many lines a diff is not drawn in the panel; the built-in Changes view shows it instead. */
const MAX_RENDERED_LINES = 1200

/** The height of a note row, which stands for a diff that is not drawn. */
const NOTE_HEIGHT = 40

const EDITORS = ["Visual Studio Code", "Cursor", "Zed"]

export function ReviewedFilesPanel(props: Pick<PanelProps, "session" | "screen">) {
  const ctx = usePlugin<typeof definition>()
  const changes = ctx.use(Changes)
  /** The files the user opened or folded by hand. Any other file is open until it is viewed. */
  const [folds, setFolds] = createSignal<ReadonlyMap<string, boolean>>(new Map())
  const [editors, setEditors] = createSignal<readonly string[]>([])

  const active = () => {
    const live = changes()

    return live.status === "active" ? live.value : undefined
  }

  const store = () => ctx.stores.viewed(props.session)
  const viewedMap = () => store().value ?? {}
  const files = createMemo((): readonly ChangedFile[] => {
    const live = active()

    return live ? pickFiles(live, props.session) : []
  })
  const byPath = createMemo(() => new Map(files().map((file) => [file.file, file])))
  // Rows are kept by path, so an update to the change set does not redraw every open diff.
  const paths = createMemo(() => files().map((file) => file.file), [], {
    equals: (a, b) => a.length === b.length && a.every((path, i) => path === b[i]),
  })

  const isViewed = (file: ChangedFile) => viewedMap()[file.file] === patchHash(file.patch)
  const viewedCount = () => files().filter(isViewed).length

  const isOpen = (file: ChangedFile) => folds().get(file.file) ?? !isViewed(file)

  const setOpen = (path: string, open: boolean) => setFolds((prev) => new Map(prev).set(path, open))
  const setAllOpen = (open: boolean) => setFolds(new Map(paths().map((path) => [path, open])))

  // A changed mark decides again whether the file is open: viewed folds it.
  const markViewed = (file: ChangedFile, viewed: boolean) => {
    store().update((draft) => {
      if (viewed) draft[file.file] = patchHash(file.patch)
      else delete draft[file.file]
    })
    setFolds((prev) => {
      const next = new Map(prev)

      next.delete(file.file)

      return next
    })
  }

  const markAllViewed = () => {
    store().update((draft) => {
      for (const file of files()) draft[file.file] = patchHash(file.patch)
    })
    setFolds(new Map())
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

  const note = (file: ChangedFile) => (
    <div class="viewed-note">
      {file.more ? ctx.t("panel.truncated") : ctx.t("panel.large", { count: patchLineCount(file.patch) })}{" "}
      <ctx.ui.Button variant="ghost" size="small" onClick={() => active()?.focus(props.session, file.file)}>
        {ctx.t("panel.show")}
      </ctx.ui.Button>
    </div>
  )

  const body = (file: () => ChangedFile) => (
    <Show when={!file().more} fallback={note(file())}>
      <NearView height={estimatedHeight(file().patch, MAX_RENDERED_LINES) ?? NOTE_HEIGHT}>
        {/* A pure rename or a binary file has no lines to draw. */}
        <Show
          when={patchLineCount(file().patch) > 0}
          fallback={<div class="viewed-note">{ctx.t("panel.nolines")}</div>}
        >
          <Show when={patchLineCount(file().patch) <= MAX_RENDERED_LINES} fallback={note(file())}>
            <Diff patch={file().patch} maxLines={MAX_RENDERED_LINES} themeType={themeType()} />
          </Show>
        </Show>
      </NearView>
    </Show>
  )

  const tool = (
    label: "action.expandAll" | "action.collapseAll" | "action.markAllRead",
    icon: "expand" | "collapse" | "check",
    disabled: () => boolean,
    onClick: () => void,
  ) => (
    <ctx.ui.Tooltip value={ctx.t(label)}>
      <ctx.ui.IconButton icon={icon} label={ctx.t(label)} size="small" disabled={disabled()} onClick={onClick} />
    </ctx.ui.Tooltip>
  )

  const none = () => files().length === 0

  return (
    <div class="viewed">
      <div class="viewed-toolbar">
        <span class="viewed-progress">{ctx.t("panel.progress", { viewed: viewedCount(), count: files().length })}</span>
        {tool("action.expandAll", "expand", none, () => setAllOpen(true))}
        {tool("action.collapseAll", "collapse", none, () => setAllOpen(false))}
        {tool("action.markAllRead", "check", () => viewedCount() === files().length, markAllViewed)}
      </div>
      <Show
        when={files().length > 0}
        fallback={<div class="viewed-note">{ctx.t(active()?.ready(props.session) ? "panel.empty" : "panel.loading")}</div>}
      >
        <For each={paths()}>
          {(path) => {
            // Keeps the last value while a file that left the list is being removed.
            const file = createMemo((last: ChangedFile) => byPath().get(path) ?? last, byPath().get(path)!)
            const open = createMemo(() => isOpen(file()))

            return (
              <>
                <FileRow
                  file={file()}
                  viewed={isViewed(file())}
                  expanded={open()}
                  previous={previousName(file().patch)}
                  editors={editors()}
                  actions={actions(file())}
                  onToggle={() => setOpen(path, !open())}
                />
                <Show when={open()}>{body(file)}</Show>
              </>
            )
          }}
        </For>
      </Show>
    </div>
  )
}
