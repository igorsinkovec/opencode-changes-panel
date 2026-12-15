import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"

export const definition = Plugin.define({
  stores: {
    /** Reviewed files of a session: the file's path, and the hash of the patch that was reviewed. */
    viewed: Store.session(Schema.Record(Schema.String, Schema.String), {}),
  },
  i18n: {
    en: {
      "panel.title": "Changes",
      "panel.progress": "{{viewed}} of {{count}} reviewed",
      "panel.all": "All changes",
      "panel.uncommitted": "Uncommitted changes",
      "panel.empty": "No changed files in this session.",
      "panel.loading": "Loading changes…",
      "panel.large": "This diff is too large to draw here ({{count}} lines).",
      "panel.truncated": "The server sent only part of this diff.",
      "panel.show": "Show in Changes",
      "row.viewed": "Reviewed",
      "row.unviewed": "Not reviewed",
      "row.open": "Open file",
      "row.menu": "File actions",
      "action.copy": "Copy diff",
      "action.attach": "Attach as context",
      "action.markRead": "Mark as reviewed",
      "action.markUnread": "Mark as unreviewed",
      "action.open": "Open file",
      "action.openIn": "Open in {{app}}",
      "action.reveal": "Show in Finder",
    },
  },
})
