import plugin from "@opencode/plugin"
import type { Git } from "./commits"
import { RequestError, createData } from "./data"
import { createDocuments } from "./diffs"
import { DEFAULT_SIDE_WIDTH, progress, render, type Env, type Marks } from "./panel"

const PANEL = "files"
/** A burst of changes reads the files and the commits once. */
const RELOAD_SECONDS = 1
const GIT_TIMEOUT_SECONDS = 30

export default plugin.defineWindow((ctx) => {
  const I18n = ctx.GetService("I18n")
  const Sessions = ctx.GetService("Sessions")
  const Server = ctx.GetService("Server")
  const Layout = ctx.GetService("Layout")
  const Diff = ctx.GetService("Diff")
  const Process = ctx.GetService("Process")
  const Store = ctx.GetService("Store")
  const changed = ctx.CreateSignal<[]>()

  const git =
    (directory: string): Git =>
    async (args) => {
      const result = await Process.RunAsync({
        program: "git",
        args: ["--no-pager", ...args],
        cwd: directory,
        env: { GIT_OPTIONAL_LOCKS: "0" },
        encoding: "utf8",
        timeout: GIT_TIMEOUT_SECONDS,
      })

      if (!result.ok) throw new Error(`git ${args.join(" ")}: ${result.error ?? result.code} ${result.stderr}`)

      return result.stdout
    }

  const data = createData({
    directory: (sessionId) => Sessions.Get(sessionId)?.directory || undefined,
    get: async <T>(path: string) => {
      const response = await Server.RequestAsync<T>("GET", path)

      if (!response.ok) throw new RequestError(response.status, path)

      return response.json as T
    },
    encode: (text) => Server.EncodeUri(text),
    source: (sessionId) => Diff.Summary(sessionId).source,
    local: () => Server.IsLocal(),
    git,
    wait: (seconds) => task.wait(seconds),
    changed: () => changed.Fire(),
  })

  const env: Env = {
    data,
    changed,
    viewed: Store.SessionValue<Marks>("viewed", {}),
    layout: Store.Value("layout", { sideWidth: DEFAULT_SIDE_WIDTH }),
    i18n: I18n,
    menu: ctx.GetService("Menu"),
    system: ctx.GetService("System"),
    app: ctx.GetService("App"),
    server: Server,
    composer: ctx.GetService("Composer"),
    workspace: ctx.GetService("Workspace"),
    side: {},
    documents: createDocuments(Diff, () => changed.Fire()),
    lists: {},
  }

  let pending: TaskHandle | undefined

  /** Reads the routed session's changes again, and its commits if they were read before. */
  const reload = () => {
    if (pending) return

    pending = task.delay(RELOAD_SECONDS, () => {
      pending = undefined

      const sessionId = Sessions.Routed()?.id
      const state = sessionId === undefined ? undefined : data.peek(sessionId)

      if (sessionId === undefined || !state) return

      void data.load(sessionId).then(() => {
        if (data.peek(sessionId)?.commitsReadAt) void data.loadCommits(sessionId)
      })
    })
  }

  const panel = ctx.AddPanel({
    id: PANEL,
    title: I18n.T("panel.title"),
    icon: "review",
    launcher: false,
    fallback: true,
    tabTitle: (sessionId) => {
      // The tab counts before the panel was ever shown.
      if (!data.peek(sessionId)) task.defer(() => void data.load(sessionId))

      const { viewed, total } = progress(env, sessionId)

      return total > 0 ? `${I18n.T("panel.title")} ${viewed}/${total}` : I18n.T("panel.title")
    },
    render: (view, props) => render(env, view, props),
    onFocus: reload,
  })

  // The tab's title is read again only when asked.
  changed.Connect(() => panel.Refresh())

  const toggle = (sessionId?: string) => {
    const id = sessionId ?? Sessions.Routed()?.id

    if (id) Layout.TogglePanel(PANEL, { sessionId: id })
  }

  ctx.AddMenuItem({
    menu: "session.panel",
    id: PANEL,
    title: I18n.T("panel.title"),
    icon: "review",
    opened: (sessionId) => Layout.PanelState(PANEL, sessionId) !== "closed",
    run: toggle,
  })

  ctx.AddCommand({
    id: "open",
    title: I18n.T("panel.title"),
    section: "session",
    requiresSession: true,
    run: () => toggle(),
  })

  // A commit made or amended elsewhere may change no file, so the end of a turn, a branch switch and the window coming
  // back to the front read again too.
  Diff.Changed.Connect(reload)
  Server.OnEvent("session.execution.").Connect(reload)
  Server.OnEvent("vcs.branch.updated").Connect(reload)
  ctx.FocusChanged.Connect((focused) => {
    if (focused) reload()
  })

  // Coming to a session starts at all changes.
  Sessions.RoutedChanged.Connect((session) => {
    const state = session && data.peek(session.id)

    if (!session || !state) return

    void data.show(session.id, undefined)
    reload()
  })
})
