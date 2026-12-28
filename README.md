# opencode-changes-panel

A **Changes** panel for [OpenCode](https://opencode.ai) Desktop: the changed files of a workspace, one row each with its diff under it and a **viewed** check.

OpenCode's built-in panel shows diffs but forgets which files you have already read.
This one remembers, per session, and shows the count in its tab: `Changes 3/39`.

It is modelled on the Changes panel of the Claude desktop app and follows its layout and behaviour, but it is not an exact clone.

## Features

- **Rows**: chevron, file type icon, file name and directory, then `+N −M` counts (zero is left out), a viewed check, an Open button and a `⋯` menu.
  The names of added and deleted files are coloured, and a renamed file shows old → new.
- **Diffs**: files are open by default, and clicking a row folds or opens it.
  Each is drawn unified with the app's own diff view, when it comes near the view.
  A diff taller than most of the panel scrolls in itself, and the list scrolls on where it ends.
  The unchanged lines left out between changes are shown as “N unmodified lines” and cannot be expanded.
- **Commits**: in a git workspace on this machine, a column on the right lists **All changes**, **Uncommitted changes** and the branch's commits since its base, each commit with its message, short hash, author and age.
  The diffs stay beside it, and its **Commits** header folds the list.
  Drag the column's left edge to change its width, which is remembered.
  In a narrow panel the column starts hidden; the toolbar button shows it over the diffs, and picking a commit hides it again.
  Where the server cannot tell the base, the list starts at the branch that was checked out when this one was created, as git's reflog records it, or else at the commit this one started at.
  The default branch, and a branch with none of these, lists its last 20 commits; a branch lists at most 100.
  The list is read again when the changed files move, when an agent's turn or a branch switch ends, when the window comes back to the front and when the pointer comes over the list.
  Picking a commit shows only its files; a merge commit is compared with its first parent.
  A commit whose diff is over 10 MB is not shown.
  **Uncommitted changes** shows the workspace's changes that are not committed, whatever the review mode, and is listed only when there are some.
- **Toolbar**: expand all, collapse all, mark all as viewed, and show or hide the commit column.
- **Viewed marks** are kept per session, per file path, together with a hash of the patch you marked.
  A viewed file is folded.
  A file that changes again goes back to not viewed.
  A commit's view and Uncommitted changes each keep their own marks, so a mark there does not change the one under All changes; the tab counts All changes.
- **`⋯` menu**: Copy diff, Attach as context (puts the file on your next prompt), Mark as viewed or not viewed, Open file (the app's file view), Open in VS Code, Cursor or Zed (only installed ones are listed), Show in Finder.

## Requirements

- OpenCode Desktop with Psychoscript plugin support (plugin contract 1.23, OpenCode 2.6).
  The GUI plugin API is experimental, so a newer app may need changes here; the SDK version the types come from is in `package.json`.
- `git` on the `PATH`, for the commit list.
- Node.js and npm, only to type-check.

## Install

The package is installed from a checkout.
Add the directory to `plugins` in your global `opencode.json`:

```json
{
  "plugins": ["/Users/you/Projects/opencode-changes-panel"]
}
```

Restart OpenCode Desktop, and answer **Enable** when it asks about the plugin.
It asks for two capabilities: `process`, to run `git`, and `workspace-write`, to open a file in another app.
The answer holds for the plugin's files as they are, so the app asks again after they change.

## Usage

Pick **Changes** in the session panel's `+` menu, or in the command palette.
The plugin's row in **Settings › Extensions › Plugins** switches it off.

The list comes from the built-in review panel's current mode.
When that mode has nothing to show, or cannot be read, it falls back to the workspace's uncommitted changes, so a workspace whose session recorded no edits still lists its working tree.

## Upgrading from the OpenCode 2.5 version

Viewed marks saved by the old version cannot be read, so every file starts as not viewed once.

## Limits

- **Large diffs**: a file of more than 10,000 changed and context lines, or a patch over 2 MiB, is not drawn; the app's diff view takes no more.
- **Diff heights** are worked out for the app's default code font and size.
  With another, a diff may leave a gap under it or scroll in itself.
- **Very large change sets**: only the rows and diffs near the view are built, so a diff height can settle as it comes near.
  The app gives a plugin 64 MiB of memory; about 12 MB of patches have been seen to fit, and 22 MB not to.
- **Images and binaries** are not previewed; only patch text is.
- **Commits** are read by running fixed `git` commands on this machine, so a workspace on a remote server has no commit column.
  In a commit's view, the `⋯` menu and the Open button act on the workspace's current file.
- **Keyboard**: the panel has no shortcuts of its own.
- **Committing** empties the uncommitted fallback list, and with it the viewed marks for those files.
- The plugin cannot replace or hide the built-in review tab; it is a second side tab.

## Development

There is nothing to build: the app loads the TypeScript in `gui/` as it is.

```sh
npm install
npm run typecheck
```

`OpenCode --plugin-dir <checkout>/gui --plugin-hot` loads a checkout for one launch and reloads it on save, and `--plugin-index` in place of `--plugin-hot` prints whether it loaded.
The app's binary is `/Applications/OpenCode.app/Contents/MacOS/OpenCode` on macOS.

Work is tracked in the repository's GitHub issues, and the rules for changing the code are in [AGENTS.md](AGENTS.md).
