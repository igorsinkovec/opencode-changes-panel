export const style = `
.reviewed {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  font-size: 12px;
}

.reviewed-toolbar {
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

.reviewed-toolbar-spacer {
  flex: 1;
}

.reviewed-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 6px;
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.12));
  color: var(--color-text-base, inherit);
}

.reviewed-row:hover {
  background: var(--color-surface-base-hover, rgba(127, 127, 127, 0.08));
}

.reviewed-row[data-viewed="true"] .reviewed-name,
.reviewed-row[data-viewed="true"] .reviewed-dir {
  opacity: 0.55;
}

.reviewed-check {
  flex: none;
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: var(--color-icon-success-base, #3fb950);
  cursor: pointer;
}

.reviewed-status {
  flex: none;
  width: 12px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--color-text-weak, inherit);
}

.reviewed-status[data-status="added"] {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.reviewed-status[data-status="deleted"] {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.reviewed-path {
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

.reviewed-dir {
  color: var(--color-text-weak, #888);
}

.reviewed-name {
  font-weight: 500;
}

.reviewed-counts {
  flex: none;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-weak, inherit);
  white-space: nowrap;
}

.reviewed-add {
  color: var(--color-icon-diff-add-base, #3fb950);
}

.reviewed-del {
  color: var(--color-icon-diff-delete-base, #f85149);
}

.reviewed-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0.6;
}

.reviewed-row:hover .reviewed-actions,
.reviewed-row[data-viewed="false"] .reviewed-actions {
  opacity: 1;
}

.reviewed-diff {
  border-bottom: 1px solid var(--color-border-weak-base, rgba(127, 127, 127, 0.2));
  background: var(--color-background-base, transparent);
}

.reviewed-note {
  padding: 8px 12px;
  color: var(--color-text-weak, inherit);
}
`
