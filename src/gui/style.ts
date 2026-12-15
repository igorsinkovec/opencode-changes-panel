export const style = `
.viewed {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  font-size: 12px;
}

.viewed-toolbar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: var(--color-background-base, transparent);
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.2));
  color: var(--color-text-weak, inherit);
}

.viewed-toolbar-spacer {
  flex: 1;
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

.viewed-row[data-viewed="true"] .viewed-name,
.viewed-row[data-viewed="true"] .viewed-dir {
  opacity: 0.55;
}

.viewed-check {
  flex: none;
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: var(--color-icon-success-base, #3fb950);
  cursor: pointer;
}

.viewed-status {
  flex: none;
  width: 12px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--color-text-weak, inherit);
}

.viewed-status[data-status="added"] {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.viewed-status[data-status="deleted"] {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.viewed-path {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.viewed-dir {
  color: var(--color-text-weak, #888);
}

.viewed-name {
  font-weight: 500;
}

.viewed-counts {
  flex: none;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-weak, inherit);
  white-space: nowrap;
}

.viewed-add {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.viewed-del {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.viewed-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0.6;
}

.viewed-row:hover .viewed-actions,
.viewed-row[data-viewed="false"] .viewed-actions {
  opacity: 1;
}

.viewed-diff {
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.2));
  background: var(--color-background-base, transparent);
}

.viewed-note {
  padding: 8px 12px;
  color: var(--color-text-weak, inherit);
}
`
