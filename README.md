# Collection Explorer for Zotero

[![Zotero 7–10](https://img.shields.io/badge/Zotero-7.0%E2%80%9310.0-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org) [![TypeScript](https://img.shields.io/badge/TypeScript-✓-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/) [![Template](https://img.shields.io/badge/Built%20with-Zotero%20Plugin%20Template-blue?style=flat-square&logo=github)](https://github.com/windingwind/zotero-plugin-template)

**Collection Explorer for Zotero** turns Zotero’s Items pane into an Explorer-style navigator:  
whenever you open a collection, its **subcollections appear as folder-like rows** at the top of the items list—just like folders at the top of a filesystem.

---

## Features

- **Explorer-style navigation**  
  Subcollections appear as clickable “folder rows” above items.

- **Back / Forward / Up navigation strip**  
  Includes history, breadcrumbs, path editing, and overflow handling in an optional navigation bar.

- **Fully aligned with Zotero’s native UI**  
  Folder rows use the exact same grid as the item table.

- **Non-invasive**  
  Doesn’t replace Zotero components; all injected UI is mounted/unmounted cleanly.

- **Works great for large hierarchical libraries**

---

## Screenshots

<p align="center">

  <img src="https://github.com/user-attachments/assets/14fa9507-221b-44bd-aab9-2baa0d55da8e" width="720" alt="Subcollections rendered as folders at the top of the item list" />

</p>

<p align="center">

  <img src="https://github.com/user-attachments/assets/ae7ffe6f-9bdf-4055-8781-43f8c34427c7" width="720" alt="Explorer rows displayed inside a subcollection with two nested folders" />

</p>

<p align="center">
  <img src="https://github.com/user-attachments/assets/ebcdd9f0-b0ae-45a9-a48b-e1b83661035b" width="360" alt="Keyboard focus on a folder row demonstrating native selection visuals" />
  &nbsp;&nbsp;&nbsp;
  <img src="https://github.com/user-attachments/assets/aa0ade31-7245-40fc-8a93-405e15101703" width="360" alt="Minimal set of child collections showing how fast folder navigation works" />
</p>

---

## ⚠️ A note from the author

I am **not a developer** and had **no previous experience with TypeScript, Zotero, UI code, or plugin architecture**.  
This entire plugin was built through **incremental guidance from LLM assistants**.

I am sharing this because:

- the plugin is useful,
- others may help to build it

**Please treat this addon as experimental.**  
If you find bugs or want to improve the code, PRs are extremely welcome.

---

## Installation

Download the latest `.xpi` from the **Releases** page of this repository.

In Zotero:  
**Tools → Add-ons → Gear icon → Install Add-on From File…**  
Select the `.xpi` and restart if prompted.

## Requirements

- **Zotero**: 7.0.0 through 10.0.x
- **Testing**: The v1.2.0 test suite passed on Zotero 10.0.11. Earlier testing used Zotero 7.0.26. The current suite covers Zotero 7 selection behavior with API fixtures.
- **Windows / macOS / Linux** (UI is platform-agnostic)

---

## Contributing

PRs welcome!

### Development requirements

Use Node.js 22.18.0 or later in the 22.x line, 24.11.0 or later in the 24.x line, or Node.js 26.0.0 or later to install dependencies and run the development tools. The Node.js range comes from `bumpp`, a dependency of `zotero-plugin-scaffold` 0.9.4.

Dependabot temporarily skips `@zotero-plugin/eslint-config` updates starting at 0.6.8. The proposed 0.6.10 release pulls in `@eslint/js` 10, which declares an optional ESLint 10 peer and triggers an npm warning with ESLint 9. Revisit the exclusion when the lint dependencies support the same ESLint major version. [Dependabot PR #17](https://github.com/thiagoelbert/collection-explorer-for-zotero/pull/17)

## License

AGPL-3.0 (same as the template). See `LICENSE`.

## Credits

Built with:

- [Zotero Plugin Template](https://github.com/windingwind/zotero-plugin-template)
- [Zotero Plugin Toolkit](https://github.com/windingwind/zotero-plugin-toolkit)
- [Zotero Types](https://github.com/windingwind/zotero-types)
- The Zotero team & community
