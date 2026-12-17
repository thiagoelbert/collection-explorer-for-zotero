/**
 * Coordinates folder-row rendering with Zotero events. Watches collection changes,
 * debounces rerenders, and exposes lifecycle helpers for the addon hooks.
 */
import { trackItemDragSource } from "../dragDrop";
import { getDocument, getPane } from "../env";
import { updateNavStrip } from "../navigation";
import {
  renderFolderRowsForCurrentCollection,
  removeFolderRows,
  teardownScrollTopCompensation,
  detachHeaderObservers,
  teardownWindowResizeListener,
  getLastRenderedCollectionID,
  getCurrentSelectionKey,
  isFolderRowsRenderCurrent,
  setRerenderTrigger,
} from "./render";

let checkInterval: any = null;
let collectionSelectCleanup: (() => void) | null = null;
let itemDragCleanup: (() => void) | null = null;
let rerenderTimer: number | null = null;
let renderInFlight = false;

/** Uses Zotero's collection-tree event binding without replacing selection methods. */
function attachCollectionSelectionListener(pane?: any): boolean {
  if (collectionSelectCleanup) return true;
  try {
    const targetPane = pane || getPane();
    const onSelect = targetPane?.collectionsView?.onSelect;
    if (!onSelect?.addListener || !onSelect?.removeListener) return false;

    const handleSelect = () => {
      maybeScheduleRerenderForCollection(80);
    };
    onSelect.addListener(handleSelect);
    collectionSelectCleanup = () => {
      try {
        onSelect.removeListener(handleSelect);
      } catch (_err) {
        /* ignored */
      }
      collectionSelectCleanup = null;
    };
    return true;
  } catch (_err) {
    return false;
  }
}

/**
 * Attempts to find the collections tree DOM node across multiple Zotero versions.
 */
function findCollectionsTreeElement(): HTMLElement | null {
  try {
    const doc = getDocument();
    const selectors = [
      "#zotero-collections-tree",
      '[data-id="zotero-collections-tree"]',
      ".collections-tree",
    ];
    for (const selector of selectors) {
      const node = doc.querySelector<HTMLElement>(selector);
      if (node) return node;
    }
    const pane = getPane();
    return (
      pane?.collectionsView?._treebox?.treeBody ||
      pane?.collectionsView?._treebox?.element ||
      null
    );
  } catch (_err) {
    return null;
  }
}

/**
 * Primary debounce wrapper; schedules folder-row rendering on a timer and RAF,
 * collapsing rapid successive collection changes.
 */
export function scheduleRerender(delay = 90) {
  if (rerenderTimer !== null) {
    clearTimeout(rerenderTimer);
    rerenderTimer = null;
  }

  rerenderTimer = setTimeout(() => {
    rerenderTimer = null;
    if (renderInFlight) {
      scheduleRerender(50);
      return;
    }
    renderInFlight = true;
    try {
      renderFolderRowsForCurrentCollection();
    } catch (_err) {
      // Ignore rendering errors; the health poll will retry without affecting Zotero.
    } finally {
      renderInFlight = false;
    }
  }, delay) as unknown as number;
}
setRerenderTrigger(scheduleRerender);

/**
 * Hooks into the collections tree (and a polling fallback) so folder rows stay in sync
 * when Zotero users navigate via mouse, keyboard, or programmatic actions.
 */
export function setupCollectionChangeListener() {
  teardownCollectionChangeListener();

  const pane = getPane();
  const hasTreeEvent = attachCollectionSelectionListener(pane);
  itemDragCleanup = trackItemDragSource(getDocument());

  const tree = hasTreeEvent ? null : findCollectionsTreeElement();
  if (!hasTreeEvent && tree) {
    const handleSelect = () => {
      try {
        maybeScheduleRerenderForCollection(180);
      } catch (_err) {
        /* ignored */
      }
    };
    tree.addEventListener("select", handleSelect, true);
    tree.addEventListener("keyup", handleSelect, true);
    collectionSelectCleanup = () => {
      tree.removeEventListener("select", handleSelect, true);
      tree.removeEventListener("keyup", handleSelect, true);
    };
  } else {
    // Tree lookup failed; fall back to timer polling below.
  }

  checkInterval = setInterval(() => {
    try {
      maybeScheduleRerenderForCollection(200);
    } catch (_err) {
      /* ignored */
    }

    try {
      updateNavStrip();
    } catch (_err) {
      /* ignored */
    }
  }, 500);
}

/** Removes every listener/interval created by `setupCollectionChangeListener`. */
export function teardownCollectionChangeListener() {
  itemDragCleanup?.();
  itemDragCleanup = null;
  if (collectionSelectCleanup) {
    try {
      collectionSelectCleanup();
    } catch (_err) {
      /* ignored */
    }
    collectionSelectCleanup = null;
  }
  if (checkInterval) {
    clearInterval(checkInterval);
    checkInterval = null;
  }
}

/**
 * Compares Zotero's currently selected collection with the last rendered ID
 * and triggers a rerender when they diverge.
 */
function maybeScheduleRerenderForCollection(delay: number) {
  const pane = getPane();
  if (!pane) return;
  const currentID = getCurrentSelectionKey();
  const lastRendered = getLastRenderedCollectionID();
  if (currentID !== lastRendered || !isFolderRowsRenderCurrent()) {
    scheduleRerender(delay);
  }
}

/** Stops timers/observers and clears injected DOM when the addon unloads. */
export function shutdownFolderRows() {
  removeFolderRows();
  teardownScrollTopCompensation();
  detachHeaderObservers();
  teardownWindowResizeListener();
  if (rerenderTimer !== null) {
    clearTimeout(rerenderTimer);
    rerenderTimer = null;
  }
  renderInFlight = false;
}
