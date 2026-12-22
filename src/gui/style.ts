export const style = `
.viewed {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  font-size: var(--font-size-small, 13px);
}

.viewed-toolbar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 8px 4px 10px;
  background: var(--color-background-base, transparent);
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.2));
  color: var(--color-text-weak, inherit);
}

.viewed-progress {
  flex: 1;
  min-width: 0;
}

/* The rows and diffs scroll with the panel; a flex column would otherwise shrink them. */
.viewed > * {
  flex: none;
}

.viewed-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 6px;
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.12));
  color: var(--color-text-base, inherit);
}

.viewed-row:hover {
  background: var(--color-surface-base-hover, rgba(127, 127, 127, 0.08));
}

.viewed-row[data-viewed="true"] .viewed-icon,
.viewed-row[data-viewed="true"] .viewed-path {
  opacity: 0.55;
}

.viewed-chevron {
  flex: none;
  display: flex;
  /* The large icon is mostly blank space around the stroke. */
  margin: -3px;
  color: var(--color-text-weak, #888);
}

.viewed-icon {
  flex: none;
  color: var(--color-text-weak, #888);
}

.viewed-path {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 6px;
  overflow: hidden;
  white-space: nowrap;
}

.viewed-name,
.viewed-dir {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* The directory gives up its room long before the name does. */
.viewed-name {
  flex: none;
  max-width: 100%;
  font-weight: var(--font-weight-regular, 400);
  color: var(--color-text-strong, inherit);
}

.viewed-dir {
  flex: 0 1 auto;
  color: var(--color-text-weak, #888);
}

.viewed-old {
  color: var(--color-text-weak, #888);
}

.viewed-row[data-status="added"] .viewed-name {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.viewed-row[data-status="deleted"] .viewed-name {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.viewed-counts {
  flex: none;
  display: flex;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.viewed-add {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.viewed-del {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.viewed-check {
  flex: none;
  display: flex;
  margin: 0;
  padding: 2px;
  border: 0;
  background: none;
  color: var(--color-text-weak, #888);
  cursor: pointer;
}

.viewed-check svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.25;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.viewed-check path {
  display: none;
}

.viewed-check[aria-checked="true"] {
  color: var(--color-text-base, inherit);
}

.viewed-check[aria-checked="true"] circle {
  fill: currentColor;
}

.viewed-check[aria-checked="true"] path {
  display: inline;
  stroke: var(--color-background-base, #fff);
  stroke-width: 1.75;
}

.viewed-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0.6;
}

/* Holds the column of a deleted file, so the checks of all rows stay in line. */
.viewed-open {
  display: flex;
  justify-content: center;
  min-width: 24px;
}

.viewed-row:hover .viewed-actions,
.viewed-row[data-viewed="false"] .viewed-actions {
  opacity: 1;
}

.viewed-diff {
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.2));
  background: var(--color-background-base, transparent);
  /* The separators of folded lines sit on the diff's own background, without a bar or a button box. */
  --diffs-bg-separator-override: transparent;
}

.viewed-note {
  padding: 8px 12px;
  color: var(--color-text-weak, inherit);
}
`
