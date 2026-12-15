# opencode-changes

A side panel for OpenCode Desktop that lists a session's changed files with a **reviewed** checkbox per file, an Open button and a `⋯` menu, the way the Claude desktop app's Changes panel does. Each file expands to the diff, drawn with [@pierre/diffs](https://www.npmjs.com/package/@pierre/diffs) — the same library the app's own Changes panel uses.

## What it adds

- **Rows**: `✓` reviewed checkbox, `A`/`M`/`D`, path, `+N −M`, Open, `⋯`.
- **Reviewed state** per session, stored per file path together with a hash of the patch you reviewed: a file that changes again goes back to unreviewed. The tab title shows `Changes 3/39`.
- **Diff on click**, one file at a time, unified or split by the library's own defaults.
- **`⋯` menu**: Copy diff, Attach as context (puts the file on your next prompt), Mark as reviewed/unreviewed, Open file (the app's file view), Open in VS Code / Cursor / Zed (only installed ones are listed), Show in Finder.
- **Filter** between all changes and the workspace's uncommitted changes.

## Install

Build it, then add the directory to the `plugins` list in your global `opencode.json`:

```json
{
  "plugins": ["/Users/you/Projects/opencode-changes"]
}
```

Restart OpenCode Desktop. Open the session panel's `+` menu and pick **Changes**, or run the **Changes** command from the command palette. The plugin's row in **Settings › Extensions › Plugins** switches the panel off.

## Develop

```sh
npm install
npm run build      # one bundle at dist/gui-experimental.cjs
npm run watch      # rebuild on change; the app reloads the panel
npm run typecheck
```

The bundle is one CommonJS file because the app loads no second chunk. `scripts/gen-langs.mjs` regenerates `src/langs.ts`; `vite.config.ts` points Shiki's grammar registry, Shiki's bundled themes and the two tokenizer backends the panel never uses at small stubs, which is what keeps the bundle from carrying every grammar and theme the library knows.

## Limits, deliberately

- **Languages**: a curated set (see `scripts/gen-langs.mjs`). A file whose language is outside it renders as plain text rather than failing.
- **Large diffs**: above 1200 lines the panel offers **Show in Changes** instead of drawing it.
- **Truncated diffs**: when the server sends only part of a diff (`more: true`), the panel says so and offers the built-in view.
- **Images and binaries** are not previewed; only patch text is.
- **Reviewed state across the two filters**: a file reviewed under *All changes* can show as unreviewed under *Uncommitted changes*, because the two modes produce different patches and the mark is tied to the patch.
- The plugin cannot replace or hide the built-in Changes tab; it is a second side tab.

Built against `@opencode/plugin` 2.2.5. The GUI plugin API is experimental, so a newer app may need a newer SDK and a rebuild.
