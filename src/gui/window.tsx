import { Command, MenuItem, Panel, Style, type MountedSession, type PanelTab, type Plugin } from "@opencode/plugin/gui"
import { Changes } from "@opencode/plugin/gui/review"
import type { definition } from "./definition"
import { ReviewedFilesPanel } from "./panel"
import { pickFiles, patchHash } from "./state"
import { style } from "./style"

export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const key = `${ctx.id}:files`
  const changes = ctx.use(Changes)
  // One shared variable is safe: the host app allows a single session.
  let current: MountedSession | undefined

  const tab: PanelTab = {
    id: "files",
    get title() {
      const session = current
      const live = changes()

      if (!session || live.status !== "active") return ctx.t("panel.tab")

      const files = pickFiles(live.value, session)
      const reviewed = ctx.stores.viewed(session).value ?? {}
      const viewed = files.filter((file) => reviewed[file.file] === patchHash(file.patch)).length

      return files.length > 0 ? `${ctx.t("panel.tab")} ${viewed}/${files.length}` : ctx.t("panel.tab")
    },
    closable: "compact",
    fallback: true,
  }

  ctx.add(Style, style)

  ctx.add(Panel, {
    id: "files",
    region: "side",
    list: (input) => {
      current = input.session

      return input.open.includes("files") ? [tab] : []
    },
    render: (props) => <ReviewedFilesPanel session={props.session} screen={props.screen} />,
  })

  ctx.add(MenuItem, (): MenuItem => {
    const session = ctx.sessions.current()

    return {
      menu: "session.panel",
      id: "files",
      title: ctx.t("panel.title"),
      icon: "review",
      opened: !!session && ctx.layout.state(key, session) !== "closed",
      run: () => {
        if (session) ctx.layout.toggle(key, session)
      },
    }
  })

  ctx.add(Command, (): Command => ({
    id: "open",
    title: ctx.t("panel.title"),
    section: "session",
    enabled: !!ctx.sessions.current(),
    run: () => {
      const session = ctx.sessions.current()

      if (session) ctx.layout.toggle(key, session)
    },
  }))
}
