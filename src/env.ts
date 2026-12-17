/**
 * Convenience wrapper that returns Zotero's main window document,
 * throwing early if the UI is not yet ready.
 */
export function getDocument(): Document {
  const win = Zotero.getMainWindow();
  if (!win) throw new Error("Main window not available");
  return win.document;
}

/**
 * Returns the active Zotero pane so call sites don't have to guard every access.
 */
export function getPane(): any {
  return Zotero.getActiveZoteroPane();
}

export type CollectionSelectionContext = {
  rows: Zotero.CollectionTreeRow[];
  row: Zotero.CollectionTreeRow | null;
  collection: any | null;
  libraryID: number | null;
  isSingle: boolean;
  isLibraryRoot: boolean;
};

/**
 * Reads the complete collection-tree selection. Zotero 10 removed the singular
 * getters, so every caller must first decide what a multi-row selection means.
 */
export function getSelectedCollectionTreeRows(
  pane: any = getPane(),
): Zotero.CollectionTreeRow[] {
  if (!pane) return [];

  try {
    const rows = pane.getCollectionTreeRows?.();
    if (Array.isArray(rows)) return rows;
  } catch (_err) {
    // Fall through to the tree-level API.
  }

  const tree = pane.collectionsView as _ZoteroTypes.CollectionTree | undefined;
  try {
    const rows = (tree as any)?.getSelectedRows?.();
    if (Array.isArray(rows)) return rows;
  } catch (_err) {
    // Fall through to the selection indexes.
  }

  let selectionCount: number | undefined;
  try {
    const selected = (tree as any)?.selection?.selected;
    if (typeof selected?.[Symbol.iterator] === "function") {
      const indexes = Array.from(selected as Iterable<number>);
      selectionCount = indexes.length;
      const rows = indexes.map((index) => (tree as any)?.getRow?.(index));
      if (rows.every(Boolean)) return rows;
    }
  } catch (_err) {
    // Fall through to the legacy pane getter if there is no plural API.
  }
  if (selectionCount !== undefined && selectionCount !== 1) return [];

  if (
    typeof pane.getCollectionTreeRows !== "function" &&
    typeof (tree as any)?.getSelectedRows !== "function"
  ) {
    try {
      const row = pane.getCollectionTreeRow?.();
      if (row) return [row];
    } catch (_err) {
      // The pane may not have a selected row yet.
    }
  }
  return [];
}

/**
 * Resolves the current collection context without invoking Zotero 10's removed
 * singular APIs. Multi-selection intentionally returns no single collection.
 */
export function getCollectionSelectionContext(
  pane: any = getPane(),
): CollectionSelectionContext {
  const rows = getSelectedCollectionTreeRows(pane);
  const isSingle = rows.length === 1;
  const row = isSingle ? rows[0] : null;

  let collections: any[] = [];
  try {
    const selected = pane?.getSelectedCollections?.();
    if (Array.isArray(selected)) collections = selected;
  } catch (_err) {
    // Try the tree API below.
  }
  if (!collections.length) {
    try {
      const selected = (
        pane?.collectionsView as any
      )?.getSelectedCollections?.();
      if (Array.isArray(selected)) collections = selected;
    } catch (_err) {
      // Zotero 7 fallback is handled below.
    }
  }
  if (
    !collections.length &&
    typeof pane?.getSelectedCollections !== "function"
  ) {
    try {
      const selected = pane?.getSelectedCollection?.();
      if (selected) collections = [selected];
    } catch (_err) {
      // No collection is selected.
    }
  }

  const collection =
    isSingle && row?.isCollection?.() ? (row as any).ref : null;
  const selectedCollection =
    collection ??
    (isSingle && collections.length === 1 ? collections[0] : null);

  let libraryIDs: number[] = [];
  try {
    const selected = pane?.getSelectedLibraryIDs?.();
    if (Array.isArray(selected)) libraryIDs = selected;
  } catch (_err) {
    // Try the tree API below.
  }
  if (!libraryIDs.length) {
    try {
      const selected = (
        pane?.collectionsView as any
      )?.getSelectedLibraryIDs?.();
      if (Array.isArray(selected)) libraryIDs = selected;
    } catch (_err) {
      // Zotero 7 fallback is handled below.
    }
  }
  if (!libraryIDs.length && typeof pane?.getSelectedLibraryIDs !== "function") {
    try {
      const selected = pane?.getSelectedLibraryID?.();
      if (typeof selected === "number") libraryIDs = [selected];
    } catch (_err) {
      // No library is selected.
    }
  }

  const rowRef = (row as any)?.ref;
  const rowLibraryID =
    typeof rowRef?.libraryID === "number"
      ? rowRef.libraryID
      : typeof rowRef?.library?.libraryID === "number"
        ? rowRef.library.libraryID
        : null;
  const libraryID =
    isSingle && libraryIDs.length === 1
      ? libraryIDs[0]
      : isSingle
        ? (selectedCollection?.libraryID ?? rowLibraryID)
        : null;
  const isLibraryRoot =
    isSingle &&
    !selectedCollection &&
    !!row &&
    (row.isLibrary?.(true) ||
      row.isGroup?.() ||
      (row as any).type === "library");

  return {
    rows,
    row,
    collection: selectedCollection,
    libraryID: typeof libraryID === "number" ? libraryID : null,
    isSingle,
    isLibraryRoot,
  };
}

/**
 * Injects a stylesheet containing the shared look-and-feel for our synthetic folder rows.
 * Only runs once per window (identified by the style element ID).
 */
export function ensureGlobalStyles(doc: Document) {
  const existing = doc.getElementById(
    "zfe-folder-row-style",
  ) as HTMLStyleElement | null;
  const ensureFolderIconRule = (styleEl: HTMLStyleElement) => {
    if (styleEl.textContent?.includes('data-item-type="zfe-folder"')) return;
    styleEl.textContent = `${styleEl.textContent ?? ""}
    .icon-item-type[data-item-type="zfe-folder"] {
      -moz-context-properties: fill, stroke;
      fill: currentColor;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='currentColor'%3E%3Cpath d='M2 4.25a1.25 1.25 0 0 1 1.25-1.25H6l1 1h6.75A1.25 1.25 0 0 1 15 5.25v7a1.25 1.25 0 0 1-1.25 1.25h-10.5A1.25 1.25 0 0 1 2 12.25z'/%3E%3Cpath d='M2 5h12v1.25H2z' opacity='.35'/%3E%3C/svg%3E");
      background-position: center;
      background-repeat: no-repeat;
      background-size: 16px 16px;
    }
    `;
  };

  if (existing) {
    ensureFolderIconRule(existing);
    return;
  }

  const style = doc.createElement("style");
  style.id = "zfe-folder-row-style";
  style.textContent = `
    .zfe-folder-row {
      transition: background-color 120ms ease, color 120ms ease;
    }
    .zfe-folder-row--dragover {
      background-color: #e6f0ff;
      box-shadow: inset 0 0 0 1px #5c8df6;
    }
    .icon-item-type[data-item-type="zfe-folder"] {
      -moz-context-properties: fill, stroke;
      fill: currentColor;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='currentColor'%3E%3Cpath d='M2 4.25a1.25 1.25 0 0 1 1.25-1.25H6l1 1h6.75A1.25 1.25 0 0 1 15 5.25v7a1.25 1.25 0 0 1-1.25 1.25h-10.5A1.25 1.25 0 0 1 2 12.25z'/%3E%3Cpath d='M2 5h12v1.25H2z' opacity='.35'/%3E%3C/svg%3E");
      background-position: center;
      background-repeat: no-repeat;
      background-size: 16px 16px;
    }
    [data-zfe-items-body] [role="row"] {
      cursor: default;
    }
    #zotero-items-tree[data-zfe-flip="1"] .virtualized-table .row.even:not(.selected):not(.zfe-folder-row) {
      background-color: var(--material-stripe) !important;
    }
    #zotero-items-tree[data-zfe-flip="1"] .virtualized-table .row.odd:not(.selected):not(.zfe-folder-row) {
      background-color: var(--material-background) !important;
    }
    .zfe-folder-row:focus,
    .zfe-folder-row:focus-visible {
      outline: none;
      box-shadow: none;
    }
  `;
  ensureFolderIconRule(style);
  const head = doc.head || doc.querySelector("head") || doc.documentElement;
  if (!head) return;
  head.appendChild(style);
}
