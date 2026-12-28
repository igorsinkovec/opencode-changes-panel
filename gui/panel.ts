import ui from "@opencode/ui"
import type { Commit } from "./commits"
import type { Data, SessionChanges } from "./data"
import { HEADER_HEIGHT, MAX_DRAWN, measureDiff, measuredHeight, summarize, type Documents, type Summary } from "./diffs"
import { UNCOMMITTED, markKey, patchHash, previousPath, splitPath, type ChangedFile } from "./model"

/** Narrower than this, the commit column would leave the files too little room, so it starts hidden and lies over them. */
const NARROW_WIDTH = 560
const MIN_SIDE_WIDTH = 180
const MAX_SIDE_WIDTH = 600
/** The room the files keep beside the column, however wide it was dragged. */
const MIN_FILES_WIDTH = 280
export const DEFAULT_SIDE_WIDTH = 300
const TOOLBAR_HEIGHT = 34
const ROW_HEIGHT = 32
/** A note that stands for a diff that is not drawn. */
const NOTE_HEIGHT = 40
/** A longer diff scrolls in itself, past this share of the panel's height. */
const DIFF_SHARE = 0.8
const MIN_DIFF_LIMIT = 240
/** How far outside the view rows and diffs are built already, and how far a scroll goes before that is worked out again. */
const DRAW_MARGIN = 600
const SCROLL_STEP = 200
/** The pointer coming back over the list reads the commits again only after this long. */
const POINT_RELOAD_MS = 5000
const EDITORS = /^(visual studio code|vs ?code|cursor|zed)$/i

const AGES: readonly [TimeUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
]

export type Marks = Record<string, string>

export interface Env {
  data: Data
  changed: ScriptSignal<[]>
  viewed: SessionStoreValue<Marks>
  layout: StoreValue<{ sideWidth: number }>
  i18n: I18nService
  menu: MenuService
  system: SystemService
  app: AppService
  server: ServerService
  composer: ComposerService
  workspace: WorkspaceService
  /** Whether the user showed or hid each session's commit column; until then it follows the panel's width. */
  side: Record<string, { narrow: boolean; open?: boolean; folded?: boolean }>
  documents: Documents
  /** What each session's file list shows. */
  lists: Record<string, ListState>
}

export interface ListState {
  /** The commit or the uncommitted changes it lists; empty for all changes. Another scope starts anew. */
  scope: string
  /** The files the user opened or folded by hand, by their mark keys. Any other file is open until it is viewed. */
  folds: Map<string, boolean>
  /** How far it is scrolled. */
  y: number
}

/** The files of what the panel shows, and the scope its viewed marks are kept under. */
function shown(state: SessionChanges): { files: readonly ChangedFile[]; scope?: string } {
  if (state.scope === UNCOMMITTED) return { files: state.uncommitted, scope: UNCOMMITTED }
  if (state.scope) return { files: state.commitFiles?.value ?? [], scope: state.scope.hash }

  return { files: state.files.value ?? [] }
}

function isViewed(marks: Marks, key: string, file: ChangedFile): boolean {
  return marks[key] !== undefined && marks[key] === patchHash(file)
}

/** How many of the files of all changes are viewed, for the tab's title. */
export function progress(env: Env, sessionId: string): { viewed: number; total: number } {
  const files = env.data.peek(sessionId)?.files.value ?? []
  const marks = env.viewed.Get(sessionId)

  return { viewed: files.filter((file) => isViewed(marks, file.file, file)).length, total: files.length }
}

function emptyText(env: Env, state: SessionChanges): string {
  const picked = state.scope

  // The entry shows only with something in it.
  if (picked === UNCOMMITTED) return env.i18n.T("panel.loading")

  if (picked) {
    if (state.commitFiles?.tooLarge) return env.i18n.T("panel.commitTooLarge")
    if (state.commitFiles?.failed) return env.i18n.T("panel.commitFailed")

    return env.i18n.T(state.commitFiles?.value ? "panel.commitEmpty" : "panel.loading")
  }

  if (state.files.failed) return env.i18n.T("panel.failed")

  return env.i18n.T(state.files.value ? "panel.empty" : "panel.loading")
}

function note(key: string, text: string): UiNode {
  return ui.col({ key, w: "full", px: 12, py: 8 }, [ui.text(text, { size: 13, color: "text-weak", wrap: true })])
}

function tool(view: View, key: string, icon: IconName, label: string, run: () => void, disabled = false): UiNode {
  return ui.iconButton({ key, icon, label, help: label, size: "small", disabled, onPress: view.Handler(run) })
}

function mark(env: Env, sessionId: string, key: string, hash: string | undefined) {
  // A changed mark decides again whether the file is open: viewed folds it.
  env.lists[sessionId]?.folds.delete(key)

  const marks = { ...env.viewed.Get(sessionId) }

  if (hash === undefined) delete marks[key]
  else marks[key] = hash

  env.viewed.Set(sessionId, marks)
  env.changed.Fire()
}

async function openMenu(env: Env, sessionId: string, directory: string, file: ChangedFile, key: string, anchor: string) {
  const T = (id: string, args?: Record<string, unknown>) => env.i18n.T(id, args)
  const gone = file.status === "deleted"
  const viewed = env.viewed.Get(sessionId)[key] === patchHash(file)
  const local = env.server.IsLocal()
  const editors = local && !gone ? env.workspace.OpenInApps().filter((app) => EDITORS.test(app.name)) : []
  const absolute = `${directory}/${file.file}`
  const items: MenuEntry[] = [
    { id: "copy", title: T("action.copy"), icon: "copy" },
    {
      id: "mark",
      title: T(viewed ? "action.markUnread" : "action.markRead"),
      icon: viewed ? "outline-eye-slash" : "outline-eye",
    },
  ]

  if (!gone) {
    items.push(
      { id: "attach", title: T("action.attach"), icon: "outline-quote" },
      { id: "open", title: T("action.open"), icon: "open-file" },
      ...editors.map((app): MenuEntry => ({
        id: `in:${app.id}`,
        title: T("action.openIn", { app: app.name }),
        icon: "square-arrow-top-right",
      })),
    )

    if (local && env.app.Platform !== "web") items.push({ id: "reveal", title: T("action.reveal"), icon: "folder" })
  }

  const picked = await env.menu.OpenAsync({ anchorKey: anchor, items })

  if (picked === "copy") env.system.CopyText(file.patch)
  if (picked === "mark") mark(env, sessionId, key, viewed ? undefined : patchHash(file))
  if (picked === "attach") env.composer.AttachFile({ path: file.file })
  if (picked === "open") env.workspace.OpenFile(sessionId, file.file)
  if (picked === "reveal") env.system.Reveal(absolute)
  if (picked?.startsWith("in:")) env.workspace.OpenIn(picked.slice(3), absolute)
}

function fileRow(
  env: Env,
  view: View,
  sessionId: string,
  directory: string,
  file: ChangedFile,
  key: string,
  open: boolean,
  viewed: boolean,
): UiNode {
  const path = splitPath(file.file)
  const previous = previousPath(file)
  const before = previous === undefined ? undefined : splitPath(previous)
  const gone = file.status === "deleted"
  const folder = (dir: string) => dir.slice(0, -1) || "."
  const directoryText =
    before && before.dir !== path.dir ? `${folder(before.dir)} → ${folder(path.dir)}` : path.dir.slice(0, -1)
  const anchor = `menu:${file.file}`
  const fade = viewed ? 0.55 : 1
  const label = env.i18n.T(viewed ? "row.viewed" : "row.unviewed")

  const name: UiNode[] = []

  if (before && before.name !== path.name) {
    name.push(ui.text(`${before.name} → `, { size: 13, color: "text-weak", noWrap: true }))
  }

  name.push(
    ui.text(path.name, {
      size: 13,
      color: file.status === "added" ? "status-success" : gone ? "status-danger" : "text-strong",
      noWrap: true,
      truncate: true,
      shrink: true,
    }),
  )

  const counts: UiNode[] = []

  if (file.additions > 0) counts.push(ui.text(`+${file.additions}`, { size: 13, tabular: true, color: "status-success" }))
  if (file.deletions > 0) counts.push(ui.text(`−${file.deletions}`, { size: 13, tabular: true, color: "status-danger" }))

  return ui.row(
    {
      key: `row:${file.file}`,
      w: "full",
      h: ROW_HEIGHT,
      shrink: false,
      pl: 10,
      pr: 8,
      gap: 6,
      align: "center",
      hover: "surface-hover",
      role: "button",
      focusable: true,
      onPress: view.Handler(() => {
        env.lists[sessionId]?.folds.set(key, !open)
        env.changed.Fire()
      }),
    },
    [
      ui.icon(open ? "chevron-down" : "chevron-right", { size: 14, color: "icon-weak", shrink: false }),
      ui.icon(`file:${path.name}`, { size: 16, shrink: false, opacity: fade }),
      ui.row(
        { grow: 1, shrink: true, minW: 0, gap: 6, align: "center", clip: true, opacity: fade, help: previous ? `${previous} → ${file.file}` : file.file },
        [
          ui.row({ shrink: true, minW: 0, align: "center" }, name),
          ui.text(directoryText, { size: 13, color: "text-weak", truncate: true, shrink: true, grow: 1, minW: 0 }),
        ],
      ),
      ui.row({ gap: 4, shrink: false }, counts),
      ui.box(
        {
          key: `viewed:${file.file}`,
          w: 16,
          h: 16,
          radius: 8,
          shrink: false,
          center: true,
          role: "checkbox",
          label,
          help: label,
          focusable: true,
          fill: viewed ? "text-base" : undefined,
          border: viewed ? "text-base" : "icon-weak",
          borderWidth: 1.25,
          onPress: view.Handler(() => mark(env, sessionId, key, viewed ? undefined : patchHash(file))),
        },
        viewed ? [ui.icon("check-small", { size: 14, color: "bg-base" })] : [],
      ),
      // Holds the column of a deleted file, so the checks of all rows stay in line.
      ui.row({ w: 24, shrink: false, justify: "center" }, gone ? [] : [
        tool(view, `open:${file.file}`, "outline-arrow-up-right", env.i18n.T("row.open"), () =>
          env.workspace.OpenFile(sessionId, file.file),
        ),
      ]),
      ui.iconButton({
        key: anchor,
        icon: "outline-dots",
        label: env.i18n.T("row.menu"),
        size: "small",
        menuTrigger: true,
        onPress: view.Handler(() => void openMenu(env, sessionId, directory, file, key, anchor)),
      }),
    ],
  )
}

function blockNote(key: string, text: string): UiNode {
  return ui.row({ key, w: "full", h: NOTE_HEIGHT, shrink: false, px: 12, align: "center" }, [
    ui.text(text, { size: 13, color: "text-weak", truncate: true, grow: 1, minW: 0 }),
  ])
}

/** What stands under an open file's row, `h` tall. */
function diffBlock(
  env: Env,
  file: ChangedFile,
  summary: Summary,
  h: number,
  document: DiffDocument | null | undefined,
): UiNode {
  const key = `diff:${file.file}`

  // A folder the server did not list whole.
  if (file.more) return blockNote(key, env.i18n.T("panel.truncated"))
  if (summary === "empty") return blockNote(key, env.i18n.T("panel.noLines"))
  if (summary === "tooLarge" || document === null) return blockNote(key, env.i18n.T("panel.large"))

  return ui.box(
    { key, w: "full", h, shrink: false, clip: true },
    document
      ? [ui.diffView({ key: `view:${file.file}`, diff: document, mode: "unified", w: "full", h: h + HEADER_HEIGHT, mt: -HEADER_HEIGHT })]
      : [],
  )
}

/**
 * The rows and the diffs of the open files. Only those near the view are built, and those of the first screen, where a
 * list that was made anew starts; empty space as tall as the rest stands for it, so a redraw costs the same however many
 * files there are.
 */
function fileList(
  env: Env,
  view: View,
  sessionId: string,
  directory: string,
  files: readonly ChangedFile[],
  list: ListState,
  width: number,
  height: number,
): UiNode[] {
  const marks = env.viewed.Get(sessionId)
  const limit = Math.max(MIN_DIFF_LIMIT, Math.round(height * DIFF_SHARE))
  const items = files.map((file) => {
    const key = markKey(file.file, list.scope)
    const viewed = isViewed(marks, key, file)
    const open = list.folds.get(key) ?? !viewed
    const summary = open ? summarize(file) : undefined
    let size = 0

    if (summary !== undefined) {
      if (file.more || summary === "empty" || summary === "tooLarge") size = NOTE_HEIGHT
      // Not measured yet: as if no line wrapped.
      else size = measuredHeight(file, width, limit) ?? (summary === "sentence" ? NOTE_HEIGHT : Math.min(summary.height, limit))
    }

    return { file, key, viewed, open, summary, size, start: 0, end: 0 }
  })
  const place = () => {
    let top = 0

    for (const item of items) {
      item.start = top
      item.end = top = top + ROW_HEIGHT + item.size
    }

    return top
  }
  const total = place()
  const y = Math.max(0, Math.min(list.y, total - height))
  const near = (from: number) =>
    items.filter((item) => item.end > from - DRAW_MARGIN && item.start < from + height + DRAW_MARGIN)
  // Those at the view come first, as their documents are made first.
  const built = new Set([...near(y), ...near(0)])
  const distance = (item: (typeof items)[number]) => Math.max(0, item.start - (y + height), y - item.end)
  const drawn = [...built]
    .filter((item) => !item.file.more && item.summary !== undefined && item.summary !== "empty" && item.summary !== "tooLarge")
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, MAX_DRAWN)

  for (const item of drawn) item.size = measureDiff(item.file, width, limit)

  place()

  const documents = env.documents.open(drawn.map((item) => item.file.patch))
  const nodes: UiNode[] = []
  let skipped = 0
  const space = (before: string) => {
    if (skipped > 0) nodes.push(ui.box({ key: `space:${before}`, w: "full", h: skipped, shrink: false }))
    skipped = 0
  }

  for (const item of items) {
    if (!built.has(item)) {
      skipped += ROW_HEIGHT + item.size
      continue
    }

    space(item.file.file)
    nodes.push(fileRow(env, view, sessionId, directory, item.file, item.key, item.open, item.viewed))

    if (item.summary === undefined) continue

    // A diff past the most that can be drawn at once keeps its place until it comes nearer.
    nodes.push(diffBlock(env, item.file, item.summary, item.size, documents.get(item.file.patch)))
  }

  space("")

  return nodes
}

function age(env: Env, time: number): string {
  const seconds = Math.max(0, Date.now() / 1000 - time)
  const [unit, size] = AGES.find(([, size]) => seconds >= size) ?? AGES[AGES.length - 1]!

  // At least one: a count of zero reads as a time to come.
  return env.i18n.RelativeTime(-Math.max(1, Math.floor(seconds / size)), unit)
}

function commitEntry(view: View, key: string, selected: boolean, children: UiNode[], run: () => void): UiNode {
  return ui.col(
    {
      key,
      w: "full",
      pad: 6,
      gap: 3,
      radius: 8,
      role: "button",
      focusable: true,
      selected,
      fill: selected ? "surface-selected" : undefined,
      hover: selected ? "surface-selected" : "surface-hover",
      onPress: view.Handler(run),
    },
    children,
  )
}

function title(text: string): UiNode {
  return ui.text(text, { size: 13, color: "text-strong", truncate: true, w: "full" })
}

/** The column's Commits section: all changes, what is not committed, then the commits. */
function commitList(env: Env, view: View, sessionId: string, state: SessionChanges, folded: boolean): UiNode {
  const pick = (picked: Commit | typeof UNCOMMITTED | undefined) => {
    const side = env.side[sessionId]

    if (side?.narrow) side.open = false
    void env.data.show(sessionId, picked)
  }
  const commits = state.commits.value
  const selected = state.scope && state.scope !== UNCOMMITTED ? state.scope.hash : state.scope
  const header = ui.row(
    {
      key: "commits-header",
      w: "full",
      px: 14,
      py: 9,
      gap: 4,
      align: "center",
      role: "button",
      focusable: true,
      onPress: view.Handler(() => {
        const side = env.side[sessionId]

        if (side) side.folded = !folded
        env.changed.Fire()
      }),
    },
    [
      ui.icon(folded ? "chevron-right" : "chevron-down", { size: 14, color: "icon-weak" }),
      ui.text(env.i18n.T("commits.title"), { size: 13, color: "text-strong", grow: 1 }),
      ui.text(commits ? String(commits.length) : "", { size: 13, color: "text-base" }),
    ],
  )

  if (folded) return ui.col({ key: "commits", w: "full", h: "full", justify: "end" }, [ui.divider(), header])

  const entries: UiNode[] = [
    commitEntry(view, "all", !selected, [title(env.i18n.T("commits.all"))], () => pick(undefined)),
  ]

  if (state.uncommitted.length > 0) {
    entries.push(
      commitEntry(view, UNCOMMITTED, selected === UNCOMMITTED, [title(env.i18n.T("commits.uncommitted"))], () =>
        pick(UNCOMMITTED),
      ),
    )
  }

  for (const commit of commits ?? []) {
    entries.push(
      commitEntry(
        view,
        commit.hash,
        selected === commit.hash,
        [
          title(commit.subject),
          ui.text(`${commit.short} · ${commit.author} · ${age(env, commit.time)}`, {
            size: 12,
            color: "text-base",
            truncate: true,
            w: "full",
          }),
        ],
        () => pick(commit),
      ),
    )
  }

  if (state.commits.failed) entries.push(note("commits-note", env.i18n.T("commits.failed")))
  else if (!commits) entries.push(note("commits-note", env.i18n.T("panel.loading")))
  else if (commits.length === 0) entries.push(note("commits-note", env.i18n.T("commits.empty")))

  return ui.col({ key: "commits", w: "full", h: "full", justify: "end" }, [
    ui.divider(),
    header,
    ui.col(
      {
        key: "commit-entries",
        w: "full",
        shrink: true,
        minH: 0,
        scrollY: true,
        px: 6,
        pb: 6,
        gap: 2,
        onHover: view.Handler((event) => {
          if (event.entered && Date.now() - state.commitsReadAt > POINT_RELOAD_MS) void env.data.loadCommits(sessionId)
        }),
      },
      entries,
    ),
  ])
}

function build(env: Env, view: View, props: PanelProps, state: SessionChanges): UiNode {
  const sessionId = props.sessionId
  const narrow = props.width < NARROW_WIDTH
  let side = env.side[sessionId]

  // Crossing the width hands the column back to the default for that width.
  if (!side || side.narrow !== narrow) side = env.side[sessionId] = { narrow, folded: side?.folded }

  const sideOpen = state.git && (side.open ?? !narrow)
  const folded = side.folded ?? false

  if (sideOpen && !folded && state.commitsReadAt === 0) task.defer(() => void env.data.loadCommits(sessionId))

  const { files, scope } = shown(state)
  const marks = env.viewed.Get(sessionId)
  const viewed = files.filter((file) => isViewed(marks, markKey(file.file, scope), file)).length
  const picked = state.scope

  let list = env.lists[sessionId]

  if (!list || list.scope !== (scope ?? "")) list = env.lists[sessionId] = { scope: scope ?? "", folds: new Map(), y: 0 }

  const setAllOpen = (open: boolean) => {
    for (const file of files) list.folds.set(markKey(file.file, scope), open)
    env.changed.Fire()
  }

  const toolbar: UiNode[] = [
    ui.text(env.i18n.T("panel.progress", { viewed, total: files.length }), {
      size: 13,
      color: "text-weak",
      grow: 1,
      noWrap: true,
    }),
  ]

  // The column marks what is picked; without the column, the toolbar names it.
  if (!sideOpen && picked) {
    const text = picked === UNCOMMITTED ? env.i18n.T("commits.uncommitted") : `${picked.short} ${picked.subject}`

    toolbar.push(ui.text(text, { size: 13, color: "text-weak", truncate: true, shrink: true, minW: 0, mr: 6 }))
  }

  const none = files.length === 0

  toolbar.push(
    tool(view, "expand-all", "expand", env.i18n.T("action.expandAll"), () => setAllOpen(true), none),
    tool(view, "collapse-all", "collapse", env.i18n.T("action.collapseAll"), () => setAllOpen(false), none),
    tool(
      view,
      "mark-all",
      "check",
      env.i18n.T("action.markAllRead"),
      () => {
        const next = { ...env.viewed.Get(sessionId) }

        for (const file of files) next[markKey(file.file, scope)] = patchHash(file)

        list.folds.clear()
        env.viewed.Set(sessionId, next)
        env.changed.Fire()
      },
      viewed === files.length,
    ),
  )

  if (state.git) {
    toolbar.push(
      tool(view, "side", "layout-right", env.i18n.T(sideOpen ? "commits.hide" : "commits.show"), () => {
        const current = env.side[sessionId]

        if (current) current.open = !sideOpen
        env.changed.Fire()
      }),
    )
  }

  const bar = ui.row(
    { key: "toolbar", w: "full", h: TOOLBAR_HEIGHT, pl: 10, pr: 8, gap: 2, align: "center", shrink: false },
    toolbar,
  )
  const room = narrow ? props.width * 0.9 : props.width - MIN_FILES_WIDTH
  const limit = (width: number) => Math.round(Math.max(MIN_SIDE_WIDTH, Math.min(width, MAX_SIDE_WIDTH, room)))
  const sideWidth = limit(env.layout.Get().sideWidth)
  // A column over the files, as in a narrow panel, takes none of their width.
  const filesWidth = sideOpen && !narrow ? props.width - sideWidth : props.width
  const rows = fileList(env, view, sessionId, state.directory, files, list, filesWidth, props.height - TOOLBAR_HEIGHT - 1)
  const filesNode = ui.col(
    {
      // Another session or scope starts at the top.
      key: `files:${sessionId}:${list.scope}`,
      w: "full",
      grow: 1,
      minH: 0,
      scrollY: true,
      onScroll: view.Handler((event) => {
        const before = Math.floor(list.y / SCROLL_STEP)

        list.y = event.y ?? 0
        if (Math.floor(list.y / SCROLL_STEP) !== before) env.changed.Fire()
      }),
    },
    rows.length > 0 ? rows : [note("empty", emptyText(env, state))],
  )
  const main = ui.col({ key: "main", w: "full", h: "full" }, [bar, ui.divider(), filesNode])

  if (!sideOpen) return ui.col({ w: "full", h: "full", fill: "bg-base" }, [main])

  const column = commitList(env, view, sessionId, state, folded)

  // A narrow panel has no room beside the files: the column lies over them, under the toolbar that hides it again.
  if (narrow) {
    return ui.box({ w: "full", h: "full", fill: "bg-base" }, [
      main,
      ui.row(
        { key: "side-over", w: sideWidth, fill: "bg-base", pin: { top: TOOLBAR_HEIGHT + 1, right: 0, bottom: 0 } },
        [ui.box({ w: 1, h: "full", shrink: false, fill: "border-weak" }), ui.col({ grow: 1, h: "full", minW: 0 }, [column])],
      ),
    ])
  }

  return ui.splitPane(
    {
      key: "split",
      w: "full",
      h: "full",
      size: props.width - sideWidth,
      minSize: props.width - limit(MAX_SIDE_WIDTH),
      maxSize: props.width - MIN_SIDE_WIDTH,
      onResize: view.Handler((event) => {
        if (event.size === undefined) return

        env.layout.Set({ sideWidth: limit(props.width - event.size) })
        env.changed.Fire()
      }),
    },
    [main, column],
  )
}

export function render(env: Env, view: View, props: PanelProps): UiNode | null {
  const state = env.data.entry(props.sessionId)

  if (!state) return note("no-session", env.i18n.T("panel.loading"))

  if (!state.files.value && state.requests.files === 0) task.defer(() => void env.data.load(props.sessionId))

  const version = [
    props.sessionId,
    env.changed.Version(),
    env.viewed.Version(),
    env.layout.Version(),
    env.documents.version(),
    env.i18n.Locale().id,
    props.width,
    props.height,
  ].join(":")

  return view.Memo("changes", version, () => build(env, view, props, state))
}
