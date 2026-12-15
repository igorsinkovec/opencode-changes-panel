# opencode-changes-panel

An OpenCode Desktop panel called **Changes**: the changed files of a workspace, one row each, with a **viewed** checkbox, an Open button and a `⋯` menu. Clicking a row expands its diff, drawn with [@pierre/diffs](https://www.npmjs.com/package/@pierre/diffs) — the same library the app's own review panel uses.

It is inspired by the Changes panel of the Claude desktop app and follows that panel's layout and behaviour, but it is not an exact clone.

The checklist is the point: OpenCode's built-in panel shows diffs but forgets which files you have already read. This one remembers, per session, and says `Changes 3/39` in its tab.

## What it does

- **Rows**: `✓` viewed checkbox, `A`/`M`/`D`, path, `+N −M`, Open, `⋯`.
- **Viewed state** per session, stored per file path together with a hash of the patch you marked: a file that changes again goes back to not viewed. The tab title counts what is left.
- **Diff on click**, one file at a time.
- **`⋯` menu**: Copy diff, Attach as context (puts the file on your next prompt), Mark as viewed / not viewed, Open file (the app's file view), Open in VS Code / Cursor / Zed (only installed ones are listed), Show in Finder.
- **The list comes from** the built-in Changes panel's current review mode, falling back to the workspace's uncommitted changes when that mode has nothing to show — so a workspace whose session recorded no edits still lists its working tree.

## Install

Build it, then add the directory to `plugins` in your global `opencode.json`:

```json
{
  "plugins": ["/Users/you/Projects/opencode-changes-panel"]
}
```

Restart OpenCode Desktop, then pick **Changes** in the session panel's `+` menu or the command palette. The plugin's row in **Settings › Extensions › Plugins** switches it off.

## Develop

```sh
npm install
npm run build      # one bundle at dist/gui-experimental.cjs
npm run watch      # rebuild on change; the app reloads the panel
npm run typecheck
```

`scripts/gen-langs.mjs` regenerates `src/langs.ts`. `vite.config.ts` points Shiki's grammar registry, Shiki's bundled themes and the two tokenizer backends the panel never uses at small stubs: that is what keeps the bundle from carrying every grammar and theme the library knows (4.2 MB instead of 11.3 MB).

## Limits, deliberately

- **Languages**: a curated set (see `scripts/gen-langs.mjs`). A file outside it renders as plain text rather than failing.
- **Large diffs**: above 1200 lines the panel offers **Show in Changes** instead of drawing it.
- **Truncated diffs**: when the server sends part of a diff (`more: true`), the panel says so and offers the built-in view.
- **Images and binaries** are not previewed; only patch text is.
- **Committing** empties the uncommitted fallback list, and with it the viewed marks for those files.
- The plugin cannot replace or hide the built-in Changes tab; it is a second side tab.

Built against `@opencode/plugin` 2.2.5, the SDK of the app it runs in. The GUI plugin API is experimental, so a newer app may need a newer SDK and a rebuild.
