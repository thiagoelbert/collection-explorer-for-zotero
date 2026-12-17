const { expect } = chai;

type TestFixtures = {
  root: Zotero.Collection;
  child: Zotero.Collection;
  grandchild: Zotero.Collection;
  emptyParent: Zotero.Collection;
  emptyChild: Zotero.Collection;
  firstBook: Zotero.Item;
  secondBook: Zotero.Item;
  childBook: Zotero.Item;
};

const TEST_PREFIX = "Collection Explorer Zotero 10";
const pluginConsoleErrors: string[] = [];
let fixtures: TestFixtures;
let originalRecursiveCollections: unknown;
let originalWindowSize: { width: number; height: number } | null = null;

const consoleListener = {
  observe(message: any) {
    const text = [
      message?.message,
      message?.errorMessage,
      message?.sourceName,
      message?.toString?.(),
    ]
      .filter(Boolean)
      .join("\n");
    if (/CollectionExplorer\.js|collection-explorer|zfe-/i.test(text)) {
      pluginConsoleErrors.push(text);
    }
  },
};

function getPane(): any {
  return Zotero.getActiveZoteroPane();
}

function getWindow(): Window {
  const win = Zotero.getMainWindow();
  if (!win) throw new Error("Zotero main window is unavailable");
  return win;
}

function getDocument(): Document {
  return getWindow().document;
}

function getFolderRows(): HTMLElement[] {
  return Array.from(
    getDocument().querySelectorAll<HTMLElement>(".zfe-folder-row"),
  );
}

function getFolderNames(): string[] {
  return getFolderRows().map(
    (row) => row.querySelector(".cell-text")?.textContent ?? "",
  );
}

function assertCondition(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) expect.fail(message);
}

function getSelectedCollectionID(): number | null {
  const collections = getPane()?.getSelectedCollections?.();
  return Array.isArray(collections) && collections.length === 1
    ? (collections[0]?.id ?? null)
    : null;
}

async function waitFor(
  predicate: () => unknown,
  message: string,
  timeout = 8000,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await Zotero.Promise.delay(50);
  }
  expect.fail(`Timed out waiting for ${message}`);
}

async function selectCollection(collectionID: number): Promise<void> {
  const selected =
    await getPane().collectionsView.selectCollection(collectionID);
  expect(
    selected,
    `collection ${collectionID} should be selectable`,
  ).to.not.equal(false);
  await waitFor(
    () => getSelectedCollectionID() === collectionID,
    `collection ${collectionID} selection`,
  );
  await getPane().itemsView.waitForLoad?.();
  await waitForPluginCollection(collectionID);
}

async function waitForPluginCollection(collectionID: number): Promise<void> {
  const expectedChildIDs = Zotero.Collections.getByParent(collectionID)
    .map((collection: Zotero.Collection) => String(collection.id))
    .sort();
  await waitFor(() => {
    const crumbs = Array.from(
      getDocument().querySelectorAll<HTMLElement>(
        "#zfe-nav-breadcrumbs [data-zfe-collection-id]",
      ),
    );
    const renderedChildIDs = getFolderRows()
      .map((row) => row.dataset.collectionId ?? "")
      .sort();
    return (
      crumbs.at(-1)?.dataset.zfeCollectionId === String(collectionID) &&
      renderedChildIDs.join(",") === expectedChildIDs.join(",")
    );
  }, `plugin render for collection ${collectionID}`);
}

async function createCollection(
  name: string,
  parentID: number | null = null,
): Promise<Zotero.Collection> {
  const collection = new Zotero.Collection();
  collection.libraryID = Zotero.Libraries.userLibraryID;
  collection.name = name;
  if (parentID != null) collection.parentID = parentID;
  await collection.saveTx();
  return collection;
}

async function addBook(
  title: string,
  collection: Zotero.Collection,
  withChildNote = false,
): Promise<Zotero.Item> {
  const item = new Zotero.Item("book");
  item.libraryID = Zotero.Libraries.userLibraryID;
  item.setField("title", title);
  await item.saveTx();
  await Zotero.DB.executeTransaction(async () => {
    await collection.addItems([item.id]);
  });

  if (withChildNote) {
    const note = new Zotero.Item("note");
    note.libraryID = item.libraryID;
    note.parentID = item.id;
    note.setNote(`<p>${TEST_PREFIX} child note</p>`);
    await note.saveTx();
  }
  return item;
}

async function createFixtures(): Promise<TestFixtures> {
  const suffix = Date.now();
  const root = await createCollection(`${TEST_PREFIX} Root ${suffix}`);
  const child = await createCollection(`${TEST_PREFIX} Child`, root.id);
  const grandchild = await createCollection(
    `${TEST_PREFIX} Grandchild`,
    child.id,
  );
  const emptyParent = await createCollection(
    `${TEST_PREFIX} Empty Parent ${suffix}`,
  );
  const emptyChild = await createCollection(
    `${TEST_PREFIX} Empty Child`,
    emptyParent.id,
  );
  const firstBook = await addBook(`${TEST_PREFIX} A Book`, root, true);
  const secondBook = await addBook(`${TEST_PREFIX} Z Book`, root);
  const childBook = await addBook(`${TEST_PREFIX} Child Book`, child);
  return {
    root,
    child,
    grandchild,
    emptyParent,
    emptyChild,
    firstBook,
    secondBook,
    childBook,
  };
}

function dispatchDoubleClick(element: Element): void {
  element.dispatchEvent(
    new (getWindow() as any).MouseEvent("dblclick", {
      bubbles: true,
      cancelable: true,
      button: 0,
    }),
  );
}

function clickNavButton(id: string): void {
  const button = getDocument().getElementById(id) as HTMLButtonElement | null;
  assertCondition(button, `${id} should exist`);
  assertCondition(!button.disabled, `${id} should be enabled`);
  button.click();
}

describe("Collection Explorer on Zotero 10", function () {
  this.timeout(30000);

  before(async function () {
    Services.console.registerListener(consoleListener as any);
    originalRecursiveCollections = Zotero.Prefs.get("recursiveCollections");
    Zotero.Prefs.set("recursiveCollections", false);
    fixtures = await createFixtures();
    await selectCollection(fixtures.root.id);
  });

  after(async function () {
    Services.console.unregisterListener(consoleListener as any);
    if (typeof originalRecursiveCollections === "boolean") {
      Zotero.Prefs.set("recursiveCollections", originalRecursiveCollections);
    }
    if (originalWindowSize) {
      getWindow().resizeTo(originalWindowSize.width, originalWindowSize.height);
    }
  });

  it("loads version 1.2.0 in Zotero 10.0.x", function () {
    expect(Zotero.version).to.match(/^10\.0\./);
    expect(Zotero.CollectionExplorer?.data?.initialized).to.equal(true);
    expect(Zotero.CollectionExplorer?.data?.config?.addonID).to.equal(
      "collection-explorer@thiago",
    );
  });

  it("shows direct items and injects child collections before the native list", async function () {
    let stage = "select root";
    try {
      await selectCollection(fixtures.root.id);
      stage = "wait for root folder";
      await waitFor(() => getFolderRows().length === 1, "root folder row");

      stage = "check folder name";
      assertCondition(
        getFolderNames().join("|") === fixtures.child.name,
        `unexpected root folders: ${getFolderNames().join("|")}`,
      );
      stage = "check direct items";
      const visibleItemIDs = Array.from(
        getPane().itemsView.getSortedItems(true),
      ) as number[];
      assertCondition(
        visibleItemIDs.includes(fixtures.firstBook.id),
        "first direct item is missing",
      );
      assertCondition(
        visibleItemIDs.includes(fixtures.secondBook.id),
        "second direct item is missing",
      );
      assertCondition(
        !visibleItemIDs.includes(fixtures.childBook.id),
        "child item leaked into direct items",
      );

      stage = "check DOM placement";
      const body = getDocument().querySelector<HTMLElement>(
        "#zotero-items-tree .virtualized-table-body",
      );
      const nativeList = body?.querySelector<HTMLElement>(".windowed-list");
      const folder = getFolderRows()[0];
      assertCondition(body, "virtualized-table-body was not found");
      assertCondition(nativeList, "windowed-list was not found");
      assertCondition(
        folder.parentElement === body,
        "folder row is not a direct body child",
      );
      assertCondition(
        nativeList.parentElement === body,
        "native list is not a direct body child",
      );
      assertCondition(
        Array.from(body.children).indexOf(folder) <
          Array.from(body.children).indexOf(nativeList),
        "folder row is not before the native list",
      );
    } catch (error) {
      expect.fail(`${stage}: ${(error as Error)?.message ?? String(error)}`);
    }
  });

  it("shows a child collection when its parent contains no items", async function () {
    await selectCollection(fixtures.emptyParent.id);
    await waitFor(
      () => getFolderRows().length === 1,
      "empty-parent folder row",
    );
    expect(getFolderNames()).to.deep.equal([fixtures.emptyChild.name]);
    expect(getPane().itemsView.getSortedItems(true)).to.deep.equal([]);
  });

  it("supports two levels plus back, forward, up, and breadcrumb navigation", async function () {
    await selectCollection(fixtures.root.id);
    await waitFor(() => getFolderRows().length === 1, "root child row");
    dispatchDoubleClick(getFolderRows()[0]);
    await waitFor(
      () => getSelectedCollectionID() === fixtures.child.id,
      "child navigation",
    );
    await waitForPluginCollection(fixtures.child.id);
    await waitFor(
      () =>
        !(getDocument().getElementById("zfe-nav-back") as HTMLButtonElement)
          .disabled,
      "enabled back button",
    );

    clickNavButton("zfe-nav-back");
    await waitFor(
      () => getSelectedCollectionID() === fixtures.root.id,
      "back navigation",
    );
    await waitForPluginCollection(fixtures.root.id);
    clickNavButton("zfe-nav-forward");
    await waitFor(
      () => getSelectedCollectionID() === fixtures.child.id,
      "forward navigation",
    );
    await waitForPluginCollection(fixtures.child.id);

    await waitFor(
      () => getFolderNames().includes(fixtures.grandchild.name),
      "grandchild row",
    );
    dispatchDoubleClick(getFolderRows()[0]);
    await waitFor(
      () => getSelectedCollectionID() === fixtures.grandchild.id,
      "grandchild navigation",
    );
    await waitForPluginCollection(fixtures.grandchild.id);
    clickNavButton("zfe-nav-up");
    await waitFor(
      () => getSelectedCollectionID() === fixtures.child.id,
      "up navigation",
    );
    await waitForPluginCollection(fixtures.child.id);

    const rootCrumb = getDocument().querySelector<HTMLElement>(
      `[data-zfe-collection-id="${fixtures.root.id}"]`,
    );
    assertCondition(rootCrumb, "root breadcrumb was not found");
    rootCrumb.click();
    await waitFor(
      () => getSelectedCollectionID() === fixtures.root.id,
      "breadcrumb navigation",
    );
    await waitForPluginCollection(fixtures.root.id);
  });

  it("does not duplicate rows after repeated selection and window resizing", async function () {
    for (let index = 0; index < 4; index += 1) {
      await selectCollection(fixtures.emptyParent.id);
      await selectCollection(fixtures.root.id);
    }
    await waitFor(
      () => getFolderRows().length === 1,
      "deduplicated folder row",
    );

    const ids = getFolderRows().map((row) => row.dataset.collectionId);
    expect(new Set(ids).size).to.equal(ids.length);

    const win = getWindow();
    originalWindowSize ??= { width: win.outerWidth, height: win.outerHeight };
    try {
      win.resizeTo(
        Math.max(900, win.outerWidth - 120),
        Math.max(650, win.outerHeight - 60),
      );
    } catch (error) {
      expect.fail(`window resize failed: ${String(error)}`);
    }
    await Zotero.Promise.delay(500);
    assertCondition(
      getFolderRows().length === 1,
      "window resize duplicated or removed folder rows",
    );
    assertCondition(
      Number(getFolderRows()[0].getBoundingClientRect().width) > 0,
      "folder row collapsed after window resize",
    );
  });

  it("preserves native item selection, sorting, and container activation", async function () {
    let stage = "select root";
    try {
      await selectCollection(fixtures.root.id);
      stage = "select native item";
      await getPane().itemsView.selectItems([fixtures.secondBook.id]);
      const selectedIDs = Array.from(
        getPane().itemsView.getSelectedItems(true),
      ) as number[];
      assertCondition(
        selectedIDs.length === 1 && selectedIDs[0] === fixtures.secondBook.id,
        `native selection mismatch: ${selectedIDs.join(",")}`,
      );

      stage = "locate title header";
      const before = Array.from(
        getPane().itemsView.getSortedItems(true),
      ) as number[];
      const beforeSortField = getPane().itemsView.getSortField();
      const beforeSortDirection = getPane().itemsView.getSortDirection();
      const titleLabel = getDocument().querySelector<HTMLElement>(
        "#zotero-items-tree .virtualized-table-header .label.title",
      );
      assertCondition(titleLabel, "native title column header was not found");
      stage = "dispatch native sort";
      const itemsView = getPane().itemsView;
      const titleColumnIndex = itemsView
        ._getColumns()
        .findIndex((column: any) => column.dataKey === "title");
      assertCondition(
        titleColumnIndex >= 0,
        "native title column is unavailable",
      );
      await itemsView._handleColumnSort(
        titleColumnIndex,
        beforeSortDirection * -1,
      );
      await Zotero.Promise.delay(750);
      const afterSortField = getPane().itemsView.getSortField();
      const afterSortDirection = getPane().itemsView.getSortDirection();
      const internalDirection =
        getPane().itemsView._sortedColumn?.sortDirection;
      const sortedAfter = Array.from(
        getPane().itemsView.getSortedItems(true),
      ) as number[];
      assertCondition(
        afterSortField === "title" &&
          internalDirection === beforeSortDirection * -1 &&
          sortedAfter.length === before.length &&
          sortedAfter.every((id) => before.includes(id)),
        `native sort handler did not complete: ${beforeSortField}/${beforeSortDirection} -> ${afterSortField}/${afterSortDirection}; internal=${internalDirection}; order=${before.join(",")}=>${sortedAfter.join(",")}`,
      );
      const after = Array.from(
        getPane().itemsView.getSortedItems(true),
      ) as number[];
      assertCondition(
        after.length === before.length && after.includes(fixtures.firstBook.id),
        "native sorting lost item rows",
      );

      stage = "locate native book row";
      const rowIndex = getPane().itemsView.getRowIndexByID(
        fixtures.firstBook.id,
      );
      assertCondition(
        typeof rowIndex === "number",
        `native row index is ${String(rowIndex)}`,
      );
      assertCondition(
        getPane().itemsView.isContainer(rowIndex),
        "book row is not a container",
      );
      getPane().itemsView.ensureRowsAreVisible([rowIndex]);
      await Zotero.Promise.delay(200);
      const nativeRow =
        getDocument().getElementById(`zotero-items-tree-row-${rowIndex}`) ??
        getPane().itemsView._treebox.getElementByIndex(rowIndex);
      assertCondition(nativeRow, "native book row is not rendered");
      stage = "activate native book row";
      const pane = getPane();
      const originalActivate = pane.onItemTreeActivate;
      let activatedIDs: number[] = [];
      pane.onItemTreeActivate = function (event: any, items: Zotero.Item[]) {
        activatedIDs = items.map((item) => item.id);
        return originalActivate.call(this, event, items);
      };
      dispatchDoubleClick(nativeRow);
      try {
        await waitFor(
          () => activatedIDs.includes(fixtures.firstBook.id),
          "native item activation",
        );
      } finally {
        pane.onItemTreeActivate = originalActivate;
      }
    } catch (error) {
      expect.fail(`${stage}: ${(error as Error)?.message ?? String(error)}`);
    }
  });

  it("fails closed for Zotero 10 collection multi-selection", async function () {
    const tree = getPane().collectionsView;
    await tree.expandToCollection(fixtures.root.id);
    await tree.expandToCollection(fixtures.emptyParent.id);
    const firstIndex = tree.getRowIndexByID(`C${fixtures.root.id}`);
    const secondIndex = tree.getRowIndexByID(`C${fixtures.emptyParent.id}`);
    tree.selection.select(firstIndex);
    tree.selection.toggleSelect(secondIndex, false);
    await waitFor(
      () => getPane().getCollectionTreeRows().length === 2,
      "two selected collection rows",
    );
    await waitFor(
      () => getFolderRows().length === 0,
      "folder-row removal on multi-select",
    );
    const nav = getDocument().getElementById(
      "zfe-nav-strip",
    ) as HTMLElement | null;
    expect(nav?.style.display).to.equal("none");
  });

  describe("Collection drop targets", function () {
    let source: Zotero.Collection;
    let destination: Zotero.Collection;
    let folderView: Zotero.Collection;
    let breadcrumbView: Zotero.Collection;

    before(async function () {
      source = await createCollection("Drag source A");
      folderView = await createCollection("Folder-row drop view B");
      destination = await createCollection("Drop destination C", folderView.id);
      breadcrumbView = await createCollection(
        "Breadcrumb drop view B",
        destination.id,
      );
    });

    for (const targetKind of ["folder row", "breadcrumb"] as const) {
      let selectedAtDrop: Zotero.Collection;
      let item: Zotero.Item;

      describe(`item drops on a ${targetKind}`, function () {
        before(function () {
          selectedAtDrop =
            targetKind === "folder row" ? folderView : breadcrumbView;
        });

        beforeEach(async function () {
          item = await addBook(
            `${targetKind} ${this.currentTest?.title}`,
            source,
          );
          await Zotero.DB.executeTransaction(async () => {
            await selectedAtDrop.addItems([item.id]);
          });
        });

        afterEach(async function () {
          item.setCollections([]);
          await item.saveTx();
        });

        function itemTransfer(): DataTransfer {
          const transfer = new (
            getWindow() as any
          ).DataTransfer() as DataTransfer;
          transfer.setData("zotero/item", String(item.id));
          return transfer;
        }

        async function startItemDrag(
          ...sourceCollections: Zotero.Collection[]
        ): Promise<DataTransfer> {
          const expectedIDs = sourceCollections.map(
            (collection) => collection.id,
          );
          await waitFor(() => {
            const view = getPane().itemsView;
            const rows = view.collectionTreeRows as Zotero.CollectionTreeRow[];
            return (
              rows.length === expectedIDs.length &&
              rows.every((row) => expectedIDs.includes((row as any).ref.id)) &&
              view.getSortedItems(true).includes(item.id)
            );
          }, "dragged item and collection context in the native items view");

          const transfer = itemTransfer();
          // Keep the synthetic drag independent of which item rows are virtualized.
          const origin = getDocument().createElement("div");
          getPane().itemsView.domEl.appendChild(origin);
          try {
            origin.dispatchEvent(
              new (getWindow() as any).DragEvent("dragstart", {
                bubbles: true,
                cancelable: true,
                dataTransfer: transfer,
              }),
            );
          } finally {
            origin.remove();
          }
          return transfer;
        }

        async function drop(transfer: DataTransfer): Promise<void> {
          const pane = getPane();
          if (pane.getCollectionTreeRows().length > 1) {
            const tree = pane.collectionsView;
            tree.selection.select(
              tree.getRowIndexByID(`C${selectedAtDrop.id}`),
            );
          }
          await selectCollection(selectedAtDrop.id);
          const selector =
            targetKind === "folder row"
              ? `.zfe-folder-row[data-collection-id="${destination.id}"]`
              : `#zfe-nav-breadcrumbs [data-zfe-collection-id="${destination.id}"]`;
          const target = getDocument().querySelector(selector);
          assertCondition(target, `missing ${targetKind} drop target`);
          target.dispatchEvent(
            new (getWindow() as any).DragEvent("drop", {
              bubbles: true,
              cancelable: true,
              dataTransfer: transfer,
            }),
          );
          // Wait for a membership transaction started synchronously by the drop handler.
          await Zotero.DB.executeTransaction(async () => {});
        }

        function expectMemberships(...collections: Zotero.Collection[]) {
          expect(new Set(item.getCollections())).to.deep.equal(
            new Set(collections.map((collection) => collection.id)),
          );
        }

        it("removes only the original membership after the selection changes from A to B", async function () {
          await selectCollection(source.id);
          await drop(await startItemDrag(source));
          expectMemberships(selectedAtDrop, destination);
        });

        it("adds the item when the source is unknown", async function () {
          await drop(itemTransfer());
          expectMemberships(source, selectedAtDrop, destination);
        });

        it("adds the item when it was dragged from a multiple-collection view", async function () {
          await selectCollection(source.id);
          const pane = getPane();
          const tree = pane.collectionsView;
          await tree.expandToCollection(selectedAtDrop.id);
          tree.selection.toggleSelect(
            tree.getRowIndexByID(`C${selectedAtDrop.id}`),
            false,
          );
          await waitFor(
            () => pane.itemsView.collectionTreeRows.length === 2,
            "multiple collections in the drag source view",
          );
          await pane.itemsView.waitForLoad?.();
          await drop(await startItemDrag(source, selectedAtDrop));
          expectMemberships(source, selectedAtDrop, destination);
        });

        it("leaves memberships intact when dropped back onto the verified source", async function () {
          await Zotero.DB.executeTransaction(async () => {
            await destination.addItems([item.id]);
          });
          await selectCollection(destination.id);
          await drop(await startItemDrag(destination));
          expectMemberships(source, selectedAtDrop, destination);
        });

        it("rejects a multi-collection payload without treating it as an item drag", async function () {
          const transfer = itemTransfer();
          transfer.setData(
            "zotero/collection",
            `${source.id},${selectedAtDrop.id}`,
          );
          await drop(transfer);
          expect(source.parentID).to.equal(false);
          expectMemberships(source, selectedAtDrop);
        });

        it("moves a single collection without changing any item membership", async function () {
          const collection = await createCollection(
            `${targetKind} collection to move`,
          );
          const transfer = itemTransfer();
          transfer.setData("zotero/collection", String(collection.id));
          await drop(transfer);
          await waitFor(
            () => collection.parentID === destination.id,
            "collection reparenting",
          );
          expectMemberships(source, selectedAtDrop);
        });
      });
    }
  });

  it("does not continuously emit plugin errors", async function () {
    await Zotero.Promise.delay(1200);
    const bufferedErrors = (Zotero.getErrors(true) as string[]).filter(
      (entry) => /CollectionExplorer\.js|collection-explorer|zfe-/i.test(entry),
    );
    expect(pluginConsoleErrors, pluginConsoleErrors.join("\n\n")).to.deep.equal(
      [],
    );
    expect(bufferedErrors, bufferedErrors.join("\n\n")).to.deep.equal([]);
  });
});
