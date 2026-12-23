# opencode-changes-panel

A **Changes** panel for [OpenCode](https://opencode.ai) Desktop: the changed files of a workspace, one row each, with a **viewed** check.

OpenCode's built-in panel shows diffs but forgets which files you have already read.
This one remembers, per session, and shows the count in its tab: `Changes 3/39`.

It is modelled on the Changes panel of the Claude desktop app and follows its layout and behaviour, but it is not an exact clone.

## Features

- **Rows**: chevron, file type icon, file name and directory, then `+N −M` counts (zero is left out), a viewed check, an Open button and a `⋯` menu.
  The names of added and deleted files are coloured, and a renamed file shows old → new.
- **Diffs**: files are open by default, and clicking a row folds or opens it.
  Each is drawn when it comes into view, with [@pierre/diffs](https://www.npmjs.com/package/@pierre/diffs), the library the app's own review panel uses.
  The view is unified, and unchanged regions are folded into “N unmodified lines” separators.
  They expand when the host's diff carries the whole file; a diff that arrives with only a few lines of context shows them as plain separators.
- **Commits**: in a git workspace, a column on the right lists **All changes**, **Uncommitted changes** and the branch's commits since its base, each commit with its message, short hash, author and age.
  The diffs stay beside it, and its **Commits** header folds the list.
  Drag the column's left edge to change its width, which is remembered.
  In a narrow panel the column starts hidden; the toolbar button shows it over the diffs, and picking a commit hides it again.
  Where the server cannot tell the base, the list starts at the branch that was checked out when this one was created, as git's reflog records it, or else at the commit this one started at.
  The default branch, and a branch with none of these, lists its last 20 commits; a branch lists at most 100.
  So does a branch whose base has a name with characters a shell could act on, such as `#` or `(`.
  The list is read again when the changed files move, when an agent's turn or a branch switch ends, when the window comes back to the front and when the pointer comes over the list.
  Picking a commit shows only its files; a merge commit is compared with its first parent.
  A commit whose diff is over 10 MB is not shown.
  **Uncommitted changes** shows the workspace's changes that are not committed, whatever the review mode, and is listed only when there are some.
- **Toolbar**: expand all, collapse all and mark all as viewed.
- **Viewed marks** are kept per session, per file path, together with a hash of the patch you marked.
  A viewed file is folded.
  A file that changes again goes back to not viewed.
  A commit's view and Uncommitted changes each keep their own marks, so a mark there does not change the one under All changes; the tab counts All changes.
- **`⋯` menu**: Copy diff, Attach as context (puts the file on your next prompt), Mark as viewed or not viewed, Open file (the app's file view), Open in VS Code, Cursor or Zed (only installed ones are listed), Show in Finder.

## Requirements

- OpenCode Desktop with GUI plugin support.
  The GUI plugin API is experimental, so a newer app may need a newer SDK and a rebuild; the SDK version this was built against is in `package.json`.
- Node.js and npm, to build it.

## Install

The package is installed from a checkout.
Build it, then add the directory to `plugins` in your global `opencode.json`:

```sh
npm install
npm run build
```

```json
{
  "plugins": ["/Users/you/Projects/opencode-changes-panel"]
}
```

Restart OpenCode Desktop.

## Usage

Pick **Changes** in the session panel's `+` menu, or in the command palette.
The plugin's row in **Settings › Extensions › Plugins** switches it off.

The list comes from the built-in Changes panel's current review mode.
When that mode has nothing to show, it falls back to the workspace's uncommitted changes, so a workspace whose session recorded no edits still lists its working tree.

## Limits

- **Commits** are read by running fixed `git log` and `git show` commands in the workspace through the OpenCode server, which asks no permission for them.
  In a commit's view, the `⋯` menu and the Open button act on the workspace's current file, and **Show in Changes** is not offered.
- **Languages**: a curated set, listed in `scripts/gen-langs.mjs`.
  A file outside it renders as plain text rather than failing.
- **Large diffs**: a diff above the size limit is not drawn; the panel offers **Show in Changes** instead.
- **Truncated diffs**: when the server sends part of a diff, the panel says so and offers the built-in view.
- **Images and binaries** are not previewed; only patch text is.
- **Keyboard**: folding and opening a diff needs the mouse; rows are not keyboard-operable.
- **Committing** empties the uncommitted fallback list, and with it the viewed marks for those files.
- The plugin cannot replace or hide the built-in Changes tab; it is a second side tab.

## Development

```sh
npm install
npm run build      # one bundle at dist/gui-experimental.cjs
npm run watch      # rebuild on change; the app reloads the panel
npm run typecheck
```

`scripts/gen-langs.mjs` regenerates `src/langs.ts`.
`vite.config.ts` replaces Shiki's grammar registry, bundled themes and unused tokenizers with stubs, which keeps the bundle from carrying every grammar and theme the library knows.

Work is tracked in the repository's GitHub issues, and the rules for changing the code are in [AGENTS.md](AGENTS.md).
