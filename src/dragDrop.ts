import { getPane } from "./env";

const ITEM_SOURCE_TYPE = "application/x-zfe-item-source-collection";
export const COLLECTION_DRAG_TYPE = "application/x-zfe-collection-id";
const collectionTypes = [
  COLLECTION_DRAG_TYPE,
  "application/x-zotero-collection-id",
  "zotero/collection",
];
const itemTypes = [
  "zotero/item",
  "zotero/items",
  "zotero/items-json",
  "application/x-zotero-item-ids",
  "application/x-zotero-items",
  "application/vnd.zotero.items+json",
  "application/vnd.zotero.item+json",
  "text/x-zotero-item",
  "text/x-zotero-items",
];

/** Records the items view's source on the drag itself so it survives rerenders. */
export function trackItemDragSource(doc: Document): () => void {
  const captureSource = (event: DragEvent) => {
    const target = event.target as Element | null;
    const view = getPane()?.itemsView;
    if (
      !event.dataTransfer ||
      !target ||
      target.closest?.(".zfe-folder-row") ||
      !view?.domEl?.contains(target)
    ) {
      return;
    }

    const rows = view.collectionTreeRows;
    const source = Array.isArray(rows)
      ? rows.length === 1
        ? rows[0]
        : null
      : view.collectionTreeRow;
    const sourceID = source?.isCollection?.() ? parseID(source.ref?.id) : null;
    if (sourceID !== null) {
      event.dataTransfer.setData(ITEM_SOURCE_TYPE, String(sourceID));
    }
  };
  doc.addEventListener("dragstart", captureSource, true);
  return () => doc.removeEventListener("dragstart", captureSource, true);
}

function parseID(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function readItemIDs(data: string): number[] {
  let values: unknown;
  try {
    const parsed = JSON.parse(data);
    values = parsed?.items ?? parsed?.ids ?? parsed;
  } catch (_err) {
    values = data.trim().split(/[,\s]+/);
  }
  const ids = (Array.isArray(values) ? values : [values]).map(parseID);
  if (ids.some((id) => id === null)) return [];
  return [...new Set(ids.filter((id): id is number => id !== null))];
}

async function fileItems(
  itemIDs: number[],
  targetID: number,
  sourceID: number | null,
): Promise<boolean> {
  if (!itemIDs.length || sourceID === targetID) return false;
  const target = Zotero.Collections.get(targetID);
  if (!target) return false;
  const source = sourceID === null ? null : Zotero.Collections.get(sourceID);

  await Zotero.DB.executeTransaction(async () => {
    await target.addItems(itemIDs);
    if (source) await source.removeItems(itemIDs);
    (Zotero as any).UndoHistory?.stageAction?.(
      source
        ? "undo-action-move-to-collection"
        : "undo-action-add-to-collection",
      { count: itemIDs.length },
    );
  });
  return true;
}

async function moveCollection(id: number, targetID: number): Promise<boolean> {
  const collection = Zotero.Collections.get(id);
  const target = Zotero.Collections.get(targetID);
  if (
    !collection ||
    !target ||
    collection.libraryID !== target.libraryID ||
    collection.parentID === targetID
  ) {
    return false;
  }

  const visited = new Set<number>();
  for (
    let parent: Zotero.Collection | false = target;
    parent;
    parent = Zotero.Collections.get(parent.parentID)
  ) {
    if (parent.id === id || visited.has(parent.id)) return false;
    visited.add(parent.id);
    if (!parent.parentID) break;
  }

  collection.parentID = targetID;
  await collection.saveTx({ undoAction: "undo-action-move-collection" } as any);
  return true;
}

function dragType(types: readonly string[], candidates: string[]) {
  return candidates.find((type) => types.includes(type));
}

export function bindCollectionDropTarget(
  element: HTMLElement,
  targetID: number,
  hoverClass: string,
  onChange: (kind: "collection" | "items") => void,
) {
  const highlight = (event: DragEvent) => {
    const transfer = event.dataTransfer;
    if (!transfer) return;
    const types = Array.from(transfer.types);
    const collectionType = dragType(types, collectionTypes);
    if (!collectionType && !dragType(types, itemTypes)) return;
    event.preventDefault();
    event.stopPropagation();
    transfer.dropEffect =
      collectionType || types.includes(ITEM_SOURCE_TYPE) ? "move" : "copy";
    element.classList.add(hoverClass);
  };

  const clearHighlight = () => element.classList.remove(hoverClass);
  const drop = async (event: DragEvent) => {
    clearHighlight();
    const transfer = event.dataTransfer;
    if (!transfer) return;
    const types = Array.from(transfer.types);
    const collectionType = dragType(types, collectionTypes);
    const itemType = dragType(types, itemTypes);
    if (!collectionType && !itemType) return;
    event.preventDefault();
    event.stopPropagation();

    try {
      if (collectionType) {
        // A collection drag may contain several IDs. Only single moves are supported.
        const id = parseID(transfer.getData(collectionType));
        if (id !== null && (await moveCollection(id, targetID))) {
          onChange("collection");
        }
      } else if (itemType) {
        const ids = readItemIDs(transfer.getData(itemType));
        const sourceID = parseID(transfer.getData(ITEM_SOURCE_TYPE));
        if (await fileItems(ids, targetID, sourceID)) onChange("items");
      }
    } catch (err) {
      Zotero.logError(err as Error);
    }
  };

  element.addEventListener("dragenter", highlight);
  element.addEventListener("dragover", highlight);
  element.addEventListener("dragleave", clearHighlight);
  element.addEventListener("drop", drop);
}
