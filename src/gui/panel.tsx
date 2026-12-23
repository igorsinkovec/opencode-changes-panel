import { For, Show, createEffect, createMemo, createSignal, on, onCleanup } from "solid-js"
import { usePlugin, type PanelProps } from "@opencode/plugin/gui"
import { Changes } from "@opencode/plugin/gui/review"
import { OutputTooLarge, commitFiles, listCommits, type Commit, type Workspace } from "./commits"
import { CommitList, type Loaded } from "./commit-list"
import type { definition } from "./definition"
import { Diff, estimatedHeight, patchLineCount, previousName } from "./diff"
import { NearView } from "./near-view"
import { holdPatches } from "./patch-cache"
import { FileRow, type FileActions } from "./row"
import { SideColumn } from "./side-column"
import { UNCOMMITTED, markKey, pickFiles, patchHash, uncommittedFiles, type ChangedFile } from "./state"

/** Above this many lines a diff is not drawn in the panel; the built-in Changes view shows it instead. */
const MAX_RENDERED_LINES = 1200

/** The height of a note row, which stands for a diff that is not drawn. */
const NOTE_HEIGHT = 40

/** Narrower than this, the commit column would leave the diffs too little room, so it starts hidden and lies over them. */
const NARROW_WIDTH = 560

/** A burst of changes to the working tree reads the commits once. */
const RELOAD_MS = 1000

/** The pointer coming back over the list reads the commits again only after this long. */
const POINT_RELOAD_MS = 5000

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
  const workspace = createMemo(
    (): Workspace | undefined => {
      const directory = props.session.location?.directory

      return directory ? { server: props.session.server, directory } : undefined
    },
    undefined,
    { equals: (a, b) => a?.server === b?.server && a?.directory === b?.directory },
  )

  const [git, setGit] = createSignal(false)
  const [commits, setCommits] = createSignal<Loaded<readonly Commit[]>>({})
  /** What the panel shows: a commit or the uncommitted changes; none means all changes. */
  const [scope, setScope] = createSignal<Commit | typeof UNCOMMITTED>()
  const commit = () => {
    const picked = scope()

    return picked === UNCOMMITTED ? undefined : picked
  }
  const uncommitted = () => scope() === UNCOMMITTED
  const [commitDiff, setCommitDiff] = createSignal<Loaded<readonly ChangedFile[]>>()
  const [panelWidth, setPanelWidth] = createSignal(NARROW_WIDTH)
  const narrow = () => panelWidth() < NARROW_WIDTH
  /** Whether the user showed or hid the commit column; until then it follows the panel's width. */
  const [sideChoice, setSideChoice] = createSignal<boolean>()
  const [sectionOpen, setSectionOpen] = createSignal(true)
  const sideOpen = () => git() && (sideChoice() ?? !narrow())
  // Only the latest request may answer: the user may have picked something else meanwhile.
  let listRequest = 0
  let diffRequest = 0
  let listReadAt = 0

  const show = (picked: Commit | typeof UNCOMMITTED | undefined) => {
    const request = ++diffRequest
    const at = workspace()

    setScope(picked)
    setCommitDiff(undefined)
    setFolds(new Map())

    if (!picked || picked === UNCOMMITTED || !at) return

    commitFiles(at, picked.hash).then(
      (value) => request === diffRequest && setCommitDiff({ value }),
      (error) => {
        console.error(error)
        if (request !== diffRequest) return

        setCommitDiff(error instanceof OutputTooLarge ? { failed: true, tooLarge: true } : { failed: true })
      },
    )
  }

  const loadCommits = () => {
    const request = ++listRequest
    const at = workspace()

    if (!at) return

    listReadAt = Date.now()
    listCommits(at).then(
      (value) => request === listRequest && setCommits({ value }),
      (error) => {
        console.error(error)
        if (request === listRequest) setCommits({ failed: true })
      },
    )
  }

  // Another session or workspace starts at all changes. Only git workspaces get the picker.
  createEffect(
    on([workspace, () => props.session.key], ([at]) => {
      let stale = false

      show(undefined)
      listRequest += 1
      setCommits({})
      setGit(false)
      onCleanup(() => (stale = true))

      void at?.server.client.vcs.get({ location: { directory: at.directory } }).then(
        (result) => !stale && setGit(result.data?.provider === "git"),
        (error) => console.error(error),
      )
    }),
  )

  // A commit made or amended elsewhere shows up as a change to the working tree's files.
  const changed = createMemo(() => {
    const live = active()
    const list = live ? [...live.diffs(props.session), ...(live.details(props.session) ?? [])] : []

    return list.map((file) => `${file.file} ${file.additions} ${file.deletions}`).join("\n")
  })

  // Reads the commits when the list comes into view, and again after the changes under it moved.
  const listShown = createMemo(() => sideOpen() && sectionOpen())
  createEffect(
    on([listShown, workspace], ([shown]) => {
      if (shown) loadCommits()
    }),
  )
  createEffect(
    on(
      changed,
      () => {
        if (!listShown()) return

        const timer = setTimeout(loadCommits, RELOAD_MS)

        onCleanup(() => clearTimeout(timer))
      },
      { defer: true },
    ),
  )

  // A reworded or empty commit changes no file, so the list is also read again when one could have been made: a turn of
  // the agent or a branch switch ended, the window came back to the front, or the pointer came over the list.
  const reload = () => {
    if (listShown()) loadCommits()
  }
  createEffect(() => {
    const data = props.session.server.data
    const id = props.session.id
    const turnEnded = (event: { data: { sessionID: string } }) => event.data.sessionID === id && reload()
    const stops = [
      data.on("session.execution.succeeded", turnEnded),
      data.on("session.execution.failed", turnEnded),
      data.on("session.execution.interrupted", turnEnded),
      data.on("vcs.branch.updated", (event) => event.location?.directory === workspace()?.directory && reload()),
    ]

    window.addEventListener("focus", reload)
    onCleanup(() => {
      for (const stop of stops) stop()
      window.removeEventListener("focus", reload)
    })
  })
  const reloadOnPoint = () => {
    if (Date.now() - listReadAt > POINT_RELOAD_MS) reload()
  }

  const hasUncommitted = () => (active()?.details(props.session)?.length ?? 0) > 0

  // Once everything is committed the entry is gone, so the panel goes back to all changes. Nothing loaded yet is not that.
  createEffect(() => {
    if (uncommitted() && active()?.details(props.session)?.length === 0) show(undefined)
  })

  createEffect(() => {
    holdPatches(uncommitted() ? files() : (commitDiff()?.value ?? []))
    onCleanup(() => holdPatches([]))
  })

  const measure = (element: HTMLDivElement) => {
    const observer = new ResizeObserver(([entry]) => {
      const width = entry!.contentRect.width

      // Crossing the width hands the column back to the default for that width.
      if (width < NARROW_WIDTH !== narrow()) setSideChoice(undefined)

      setPanelWidth(width)
    })

    observer.observe(element)
    onCleanup(() => observer.disconnect())
  }

  const pick = (picked: Commit | typeof UNCOMMITTED | undefined) => {
    show(picked)
    if (narrow()) setSideChoice(false)
  }

  const files = createMemo((): readonly ChangedFile[] => {
    if (commit()) return commitDiff()?.value ?? []

    const live = active()

    if (!live) return []

    return uncommitted() ? uncommittedFiles(live, props.session) : pickFiles(live, props.session)
  })
  const byPath = createMemo(() => new Map(files().map((file) => [file.file, file])))
  // Rows are kept by path, so an update to the change set does not redraw every open diff.
  const paths = createMemo(() => files().map((file) => file.file), [], {
    equals: (a, b) => a.length === b.length && a.every((path, i) => path === b[i]),
  })

  const key = (file: ChangedFile) => markKey(file.file, uncommitted() ? UNCOMMITTED : commit()?.hash)
  const isViewed = (file: ChangedFile) => viewedMap()[key(file)] === patchHash(file.patch)
  const viewedCount = () => files().filter(isViewed).length

  const isOpen = (file: ChangedFile) => folds().get(file.file) ?? !isViewed(file)

  const setOpen = (path: string, open: boolean) => setFolds((prev) => new Map(prev).set(path, open))
  const setAllOpen = (open: boolean) => setFolds(new Map(paths().map((path) => [path, open])))

  // A changed mark decides again whether the file is open: viewed folds it.
  const markViewed = (file: ChangedFile, viewed: boolean) => {
    store().update((draft) => {
      if (viewed) draft[key(file)] = patchHash(file.patch)
      else delete draft[key(file)]
    })
    setFolds((prev) => {
      const next = new Map(prev)

      next.delete(file.file)

      return next
    })
  }

  const markAllViewed = () => {
    store().update((draft) => {
      for (const file of files()) draft[key(file)] = patchHash(file.patch)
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
    copy: () => void ctx.system.copy(file.source ?? file.patch),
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
      {/* The built-in view shows the workspace's changes, not a commit's. */}
      <Show when={!commit()}>
        <ctx.ui.Button variant="ghost" size="small" onClick={() => active()?.focus(props.session, file.file)}>
          {ctx.t("panel.show")}
        </ctx.ui.Button>
      </Show>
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

  const emptyText = () => {
    // The entry shows only with something in it, so an empty view is one still loading.
    if (uncommitted()) return ctx.t("panel.loading")
    if (!commit()) return ctx.t(active()?.ready(props.session) ? "panel.empty" : "panel.loading")
    if (commitDiff()?.tooLarge) return ctx.t("panel.commitTooLarge")
    if (commitDiff()?.failed) return ctx.t("panel.commitFailed")

    return ctx.t(commitDiff()?.value ? "panel.commitEmpty" : "panel.loading")
  }

  return (
    <div class="viewed-layout" data-narrow={String(narrow())} ref={measure}>
      <div class="viewed">
        <div class="viewed-toolbar">
          <span class="viewed-progress">{ctx.t("panel.progress", { viewed: viewedCount(), count: files().length })}</span>
          {/* The column marks the picked commit; without the column, the toolbar names it. */}
          <Show when={!sideOpen() && commit()}>
            {(picked) => (
              <span class="viewed-scope" title={picked().subject}>
                {picked().short} {picked().subject}
              </span>
            )}
          </Show>
          <Show when={!sideOpen() && uncommitted()}>
            <span class="viewed-scope">{ctx.t("commits.uncommitted")}</span>
          </Show>
          {tool("action.expandAll", "expand", none, () => setAllOpen(true))}
          {tool("action.collapseAll", "collapse", none, () => setAllOpen(false))}
          {tool("action.markAllRead", "check", () => viewedCount() === files().length, markAllViewed)}
          <Show when={git()}>
            <ctx.ui.Tooltip value={ctx.t(sideOpen() ? "commits.hide" : "commits.show")}>
              <ctx.ui.IconButton
                icon="layout-right"
                label={ctx.t(sideOpen() ? "commits.hide" : "commits.show")}
                size="small"
                onClick={() => setSideChoice(!sideOpen())}
              />
            </ctx.ui.Tooltip>
          </Show>
        </div>
        <Show
          when={files().length > 0}
          fallback={<div class="viewed-note">{emptyText()}</div>}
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
      <Show when={sideOpen()}>
        <SideColumn
          width={ctx.stores.layout.value.sideWidth}
          panelWidth={panelWidth()}
          overlay={narrow()}
          onResize={(width) =>
            ctx.stores.layout.update((draft) => {
              draft.sideWidth = width
            })
          }
        >
          <CommitList
            commits={commits()}
            selected={uncommitted() ? UNCOMMITTED : commit()?.hash}
            uncommitted={hasUncommitted()}
            open={sectionOpen()}
            onToggle={() => setSectionOpen(!sectionOpen())}
            onSelect={pick}
            onPoint={reloadOnPoint}
          />
        </SideColumn>
      </Show>
    </div>
  )
}
