# AGENTS.md

Instructions for AI coding agents working in this repository.
`CLAUDE.md` is a symlink to this file, so edit `AGENTS.md`.
It holds only the rules an agent cannot work out from the code; people start at `README.md`, and the GitHub issues say what is left.

## Rules

- Work on one issue at a time and do only what it asks.
  Build nothing for later issues.
- No fake data, placeholder rows or controls that do nothing: what is not built is left out.
- Do not document folders, tools or behaviour that do not exist.
- The GUI is a Psychoscript plugin in `gui/`: check the types in the installed `@opencode/plugin` SDK (`gui-experimental/opencode.d.ts`) before using a service, a node or a property.
  Bump the SDK and the `contract` in `plugin.toml` only when the app they target moves.
- The app strips the types and loads the source, so use only TypeScript that can be erased (no enums or parameter properties) and no npm package at run time.
- Every user-visible string goes through `I18n.T`, with its English entry in `gui/locales/en.json`.
  A placeholder named `count` picks a plural form, so use it only with `.one` and `.other` entries.
- Draw with `ui.*` nodes and semantic colour tokens, never hard-coded colours.
- Do not touch the app's panel state, and never claim to replace the built-in review panel, because a plugin cannot.
- Run `git` through `Process` with a list of arguments, never through a shell.
  A new capability in `plugin.toml` is a permission the user has to grant, so say why it is needed.
- Nothing goes in `src/index.ts` beyond the plugin id.

## Before you finish

- `npm run typecheck` passes.
- The app loads the plugin: `--plugin-index`, as the README describes, lists it as `On`.
  The type check does not catch everything the loader rejects.
- Look at the panel in the app with a workspace that has changes.
- In a worktree, run `npm install` first.
  The app loads the plugin from one configured directory, so a change in a worktree reaches the app only if that directory is the worktree, or the app is started with `--plugin-dir`.

## Issues

- The backlog is GitHub Issues, not a file in the tree: `gh issue list`, `gh issue view <number>`.
- All work begins with an issue.
  Never start work on your own: no branch, no edit and no commit without an issue that names it.
  If no open issue describes the work asked for, offer to open one, and open it only when the operator asks; never open or edit an issue on your own initiative.
- The exception is an operator who explicitly asks for work without an issue; the commit then names no issue, and the reply says so.
  Finding something to fix while working is not that permission: offer an issue for it and leave it alone.
- An issue labelled `blocked` or `decide` waits for the maintainer to remove that label; do not start it and do not work around it.
- Close an issue with the commit that finishes it: `closes #4` in the commit body.
  Use `refs #4` for an issue that stays open: a migration, a mention, a partial step.
  Never close an issue the work did not finish.

## Conventions

- Issue title: sentence case, no full stop, the outcome in the imperative: `Preview deleted files`.
  A question that needs the maintainer's answer starts with `Decide`: `Decide the ⋯ menu order`.
  No prefixes such as `feat:` or `[panel]`.
- Labels: exactly one type, at least one area, and a status only where the maintainer set it.
  The type is the commit type the work will carry: `feat`, `fix`, `docs`, `refactor`, `build` or `chore`.
  The area is one of the repository's existing area labels; a new area is a new label, created with the issue that needs it.
  The status is `blocked` or `decide`.
- Branch: `<issue-number>-<short-name>`, lowercase, hyphens, the short name taken from the issue title and at most four words: `2-preview-deleted-files`.
  One branch per issue, cut from `master`.
  For work an operator asked for without an issue, the branch is `<short-name>`.
- Worktree folder: `opencode-changes-panel-<issue-number>-<short-name>`, beside the main folder, not inside it; for work without an issue, `opencode-changes-panel-<short-name>`.
- Commit: [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), `<type>(<scope>): <summary>`, for example `feat(panel): add a viewed checkbox to the file rows`.
  The summary is imperative, lowercase, with no full stop.
  The scope is the issue's first area label, or `repo` when the change belongs to none.
  The body names the issue; the subject never does.

  | Type | Use for |
  | --- | --- |
  | `feat` | a new feature |
  | `fix` | a bug fix |
  | `docs` | documentation only |
  | `refactor` | a code change that is neither a feature nor a fix |
  | `build` | build system, dependencies, tools |
  | `chore` | anything else that does not touch the product |

## Documentation

- Docs change in the same commit as the behaviour they describe.
- `README.md` says what the plugin is, how to install it and how to develop it; this file holds rules only.
  A fact that can be read from the code, the `package.json` scripts or the issues goes in neither.
- One sentence per line in Markdown, so a change to one sentence is a change to one line.
