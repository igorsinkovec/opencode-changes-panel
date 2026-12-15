# Backlog

One line per item, newest last. Tick `[ ]` to `[x]` yourself; nothing moves on its own.

An ID is permanent and never reused. A commit that closes an item says `closes CP-3` in its body, so `git log --grep=CP-3` tells the whole story. Done lines stay where they are until the file gets long, and pruning happens with the commit that does it.

## Panel

- [ ] CP-1 — Decide the `⋯` menu order: **Open file** sits after Mark as viewed; Claude puts it lower, but Open is the action used most.
- [ ] CP-2 — Preview deleted files: a `D` row has no content to show, only the removed lines. Either render the patch as the file's last state or leave a note that it is gone.
- [ ] CP-3 — Name clash check: our tab reads **Changes** and the built-in strip can read **Changes** too. Confirm the two are tellable apart once both are open.

## Diff

- [ ] CP-4 — Tokenize off the main thread: the bundle carries no worker, so a 1200-line diff is highlighted on the UI thread. Measure a large file first; if it hitches, either add a worker or lower the cap.

## Viewed state

- [ ] CP-5 — Decide what a commit should do to viewed marks. Today the uncommitted fallback empties and the marks go with it; storing marks per path only would survive it, at the cost of a stale tick after the next edit.

## Publishing

- [ ] CP-6 — Publish to npm as `opencode-changes-panel`: pick a licence, add `repository`, remove `"private": true`, set 0.1.0, and switch the README's images (when there are any) to absolute raw URLs.
- [ ] CP-7 — Check the published package on a clean app profile: install with `opencode plugin add`, confirm the panel loads, then confirm a failing bundle is reported instead of breaking the window.
