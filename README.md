# Dark Mode for Google Docs

Dark pages, menus and sidebars for Google Docs, with photos left in their true colours.

## Install
1. Download [docs-dark-mode.zip](https://github.com/eganbauersfeld/docs-dark-mode/releases/latest/download/docs-dark-mode.zip) and unzip it somewhere permanent.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `docs-dark-mode` folder.
4. Reload any Google Doc.

The button in the corner of a doc turns the page white for proofreading. Other settings are under the extension's icon.

## How it works
- `src/page-canvas.js` changes each colour as Docs paints text and shapes onto its page canvas. Images are drawn separately and left alone.
- `src/theme-ui.js` reads the stylesheets Docs loads and adds a dark copy of every colour rule.
- `src/page-tools.js` adds the corner proofread button and returns you to your place after a reload.
- `src/color.js` holds the colour curves (`CURVES`). After editing it, copy the change into `src/color-page.js`.

It collects nothing and makes no network requests. The document itself is never modified.
