# AGENTS.md

How an agent works in this repository. `README.md` says what the project is; `BACKLOG.md` says what is left; this file
says how to change things. The rules in `~/Projects/AGENTS.md` still apply — this file adds to them, it does not repeat
them.

## What this is

One OpenCode Desktop GUI plugin, published as `opencode-changes-panel`. It adds a side panel called **Changes**: the
workspace's changed files, one row each, with a viewed checkbox that the app's built-in review panel does not have. The
plugin id is `changes-panel`; the panel and its tab are titled **Changes**.

The app loads the plugin from this directory, listed in `~/.config/opencode/opencode.json`. `npm run watch` rebuilds
`dist/gui-experimental.cjs`, and the app reloads the panel on each rebuild — no restart, and no restart of the session.

## Commands

```sh
npm install
npm run build          # one CommonJS bundle at dist/gui-experimental.cjs
npm run watch          # rebuild on every change, which reloads the panel in the app
npm run typecheck      # tsc against the SDK types
node scripts/gen-langs.mjs   # regenerate src/langs.ts after editing the language list
```

There are no tests. The verification loop is: `npm run typecheck`, `npm run build`, then look at the panel in the app
with a workspace that has changes.

## Where things live

| File | What it owns |
| --- | --- |
| `src/index.ts` | The server part. It exists only to give the plugin its id; nothing goes in it beyond that. |
| `src/gui.tsx` | The `./gui-experimental` entry: `Plugin.define` over the definition and the window setup. |
| `src/gui/definition.ts` | Declared stores and every user-visible string, in `i18n.en`. |
| `src/gui/window.tsx` | What the plugin contributes: the panel, its tab title, the `+` menu item, the command. |
| `src/gui/panel.tsx` | The list, the accordion, the diff guard, and the actions wiring. |
| `src/gui/row.tsx` | One file row: checkbox, badge, path, counts, Open, `⋯` menu. |
| `src/gui/diff.tsx` | `@pierre/diffs` rendering, the parse cache, and the language fallback. |
| `src/gui/state.ts` | `pickFiles`, the patch hash, path splitting. |
| `src/gui/style.ts` | All CSS, as one string registered through `Style`. |
| `src/langs.ts` | Generated. The only place grammars are listed. |
| `src/stub-*.ts` | Stubs that keep megabytes out of the bundle. |

## Rules

- **One backlog item at a time.** Do what `BACKLOG.md` names and nothing else; no scaffolding for later items.
- **Use only what the installed SDK exports.** `@opencode/plugin` is pinned to the app's version (2.2.5). Bump it only
  when the target app moves, and re-read the types: `Ui` here has `Icon`, `Button`, `IconButton`, `Tooltip` and `Menu`,
  and no `Select`, `Switch`, `TextInput` or `Dialog`.
- **Every string goes through `ctx.t`,** with its English entry in `definition.ts`. No literals in components.
- **Never draw a diff by hand.** It is `@pierre/diffs` with `pierre-light`/`pierre-dark`, which is what makes the panel
  agree with the app. Keep `parsePatch`'s cache, and keep the 1200-line guard before rendering.
- **Keep the bundle small.** A new dependency is a size decision: build before and after. The aliases in
  `vite.config.ts` exist to stop Shiki's full grammar table, its themes and two unused tokenizers from being inlined —
  removing one needs a measured reason.
- **A new language goes into `scripts/gen-langs.mjs`,** never into `src/langs.ts` by hand. A file whose language is not
  in the set must render as plain text, not fail.
- **Styles live in `style.ts`,** in `viewed-*` classes, using the app's CSS variables where one exists rather than a
  hard-coded colour.
- **Do not touch the app's panel state.** Read the `Changes` contract (`diffs`, `details`, `watch`, `focus`); never
  claim to replace the built-in review panel, because a plugin cannot.
- **No fake data, no placeholder rows, no controls that do nothing.** What is not built is not shown.

## Backlog

`BACKLOG.md` holds open items only. Add an item before starting work on something nobody wrote down, and close it with
the commit that finishes it (`closes CP-4`). Never reorder, reword or delete a line the maintainer wrote without being
asked; ticking a box is theirs to do.

## Commits and publishing

Imperative subject line, no full stop: `Add a viewed checkbox to the file rows`. Reference the item when one exists.
The package is not published yet: `"private": true` stays until the maintainer decides on a licence, and the version
stays `0.1.0` until the first release. `npm run build` runs before a publish through `prepublishOnly`.
