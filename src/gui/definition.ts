import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"

export const definition = Plugin.define({
  stores: {
    /** How the panel is laid out, the same for every session. */
    layout: Store.global(Schema.Struct({ sideWidth: Schema.Number }), { sideWidth: 300 }),
    /** Reviewed files of a session: the file's path (see `markKey`), and the hash of the patch that was reviewed. */
    viewed: Store.session(Schema.Record(Schema.String, Schema.String), {}),
  },
  i18n: {
    en: {
      "panel.title": "Changes",
      "panel.tab": "Changes",
      "panel.progress": "{{viewed}} of {{count}} viewed",
      "panel.empty": "No changed files in this workspace.",
      "panel.loading": "Loading…",
      "panel.large": "This diff is too large to draw here ({{count}} lines).",
      "panel.nolines": "There are no changed lines to show.",
      "panel.truncated": "The server sent only part of this diff.",
      "panel.show": "Show in Changes",
      "panel.commitEmpty": "This commit changes no files.",
      "panel.commitFailed": "Could not read this commit.",
      "panel.commitTooLarge": "This commit is too large to show here.",
      "commits.title": "Commits",
      "commits.show": "Show commits",
      "commits.hide": "Hide commits",
      "commits.all": "All changes",
      "commits.uncommitted": "Uncommitted changes",
      "commits.empty": "No commits on this branch yet.",
      "commits.failed": "Could not read the commits.",
      "row.viewed": "Viewed",
      "row.unviewed": "Not viewed",
      "row.open": "Open file",
      "row.menu": "File actions",
      "action.copy": "Copy diff",
      "action.attach": "Attach as context",
      "action.markRead": "Mark as viewed",
      "action.markUnread": "Mark as not viewed",
      "action.expandAll": "Expand all",
      "action.collapseAll": "Collapse all",
      "action.markAllRead": "Mark all as viewed",
      "action.open": "Open file",
      "action.openIn": "Open in {{app}}",
      "action.reveal": "Show in Finder",
    },
  },
})
