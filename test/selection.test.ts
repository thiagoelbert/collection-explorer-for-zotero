import { getCollectionSelectionContext } from "../src/env";

describe("Collection selection compatibility", function () {
  const { expect } = chai;
  const collection = { id: 12, libraryID: 1 };
  const collectionRow = { isCollection: () => true, ref: collection };
  const libraryRow = {
    isCollection: () => false,
    isLibrary: () => true,
    ref: { libraryID: 1 },
  };

  it("uses the Zotero 7 singular getter for a collection row", function () {
    const context = getCollectionSelectionContext({
      getCollectionTreeRow: () => collectionRow,
    });
    expect(context.rows).to.deep.equal([collectionRow]);
    expect(context.collection).to.equal(collection);
    expect(context.libraryID).to.equal(1);
  });

  it("uses the Zotero 7 singular getter for a library root", function () {
    const context = getCollectionSelectionContext({
      getCollectionTreeRow: () => libraryRow,
    });
    expect(context.rows).to.deep.equal([libraryRow]);
    expect(context.isLibraryRoot).to.equal(true);
    expect(context.collection).to.equal(null);
    expect(context.libraryID).to.equal(1);
  });

  it("preserves single, empty, and multiple indexed selections", function () {
    const rows = [libraryRow, collectionRow];
    const selected = new Set([1]);
    let singularCalls = 0;
    const pane = {
      collectionsView: {
        selection: { selected },
        getRow: (i: number) => rows[i],
      },
      getCollectionTreeRow: () => {
        singularCalls++;
        return libraryRow;
      },
    };
    expect(getCollectionSelectionContext(pane).collection).to.equal(collection);
    selected.clear();
    expect(getCollectionSelectionContext(pane).rows).to.deep.equal([]);
    selected.add(0).add(1);
    const multiple = getCollectionSelectionContext(pane);
    expect(multiple.rows).to.deep.equal(rows);
    expect(multiple.isSingle).to.equal(false);
    expect(multiple.collection).to.equal(null);
    pane.collectionsView.getRow = () => {
      throw new Error("The tree is rebuilding");
    };
    expect(getCollectionSelectionContext(pane).isSingle).to.equal(false);
    expect(singularCalls).to.equal(0);
  });

  it("prefers Zotero 10 plural results and preserves empty and multiple selections", function () {
    let rows = [collectionRow, libraryRow];
    let singularCalls = 0;
    const pane = {
      getCollectionTreeRows: () => rows,
      collectionsView: {
        selection: { selected: new Set([0]) },
        getRow: () => libraryRow,
      },
      getCollectionTreeRow: () => {
        singularCalls++;
        return libraryRow;
      },
    };
    expect(getCollectionSelectionContext(pane).rows).to.deep.equal(rows);
    expect(getCollectionSelectionContext(pane).isSingle).to.equal(false);
    rows = [];
    expect(getCollectionSelectionContext(pane).rows).to.deep.equal([]);
    rows = [collectionRow];
    expect(getCollectionSelectionContext(pane).collection).to.equal(collection);
    expect(singularCalls).to.equal(0);
  });
});
