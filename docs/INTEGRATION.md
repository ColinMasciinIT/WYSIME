# Integration guide

## Form integration

The simplest integration targets an existing textarea:

```html
<form method="post">
  <textarea id="description" name="description"></textarea>
  <button type="submit">Save</button>
</form>
```

```javascript
import { WYSIMEditor } from "wysime";
import "wysime/style.css";

const editor = new WYSIMEditor("#description");
```

The textarea value is synchronized before normal form submission.

## Interface language

The built-in interface and dialogs are available in French and English:

```javascript
new WYSIMEditor("#description", { locale: "fr" });
new WYSIMEditor("#description", { locale: "en" });
```

French is the default. A custom `placeholder` still overrides the localized default placeholder.

## API-based applications

```javascript
const editor = new WYSIMEditor("#description", {
  initialValue: documentData.markdown,
  onChange(markdown) {
    state.currentMarkdown = markdown;
  }
});

await fetch(`/api/documents/${documentId}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ markdown: editor.getMarkdown() })
});
```

## Upload adapter contract

The browser-side adapter receives the selected `File` and editor instance:

```javascript
async function uploadImage(file, editor) {
  // validate or preprocess if desired
  // upload to your server or object storage
  return {
    url: "/uploads/generated-name.webp",
    alt: file.name,
    width: "60%"
  };
}
```

Server-side recommendations:

- verify authentication and authorization;
- enforce a request-size limit independently of the UI;
- inspect the actual file type, not only the browser MIME string;
- generate server-side storage names instead of trusting the original filename;
- prevent path traversal;
- serve uploads with appropriate `Content-Type` and security headers;
- apply your own antivirus/content-scanning policy where relevant.

## Internal links

Do not make the editor discover the host application's navigation itself. Pass destinations explicitly:

```javascript
const internalLinks = routes.map((route) => ({
  label: route.title,
  href: route.path
}));

new WYSIMEditor("#description", { internalLinks });
```

This keeps the package independent from the host routing system.

## Custom dialogs

Each structured insertion dialog can be replaced. A custom link resolver receives the selected text and editor-provided options:

```javascript
new WYSIMEditor("#description", {
  linkDialog: async (selection, { internalLinks, locale }) => {
    const result = await myApplicationModal({ selection, internalLinks });
    return result && {
      href: result.url,
      label: result.label,
      title: result.tooltip
    };
  }
});
```

Equivalent hooks exist for tables, code blocks, callouts, steps, equations (`equationDialog`), charts/diagrams (`visualDialog`) and images (`imageDialog`).

`visualDialog` receives `{ locale, visualRuntime }` for insertion, plus `{ initial: { kind, source }, mode: "edit" }` when the pencil of an existing chart or diagram is used. `imageDialog(image, { locale, sanitizeOptions })` must resolve to `{ alt, title, width, align, href, src }` or `null`.

Structured actions preserve the editor selection while dialogs are open. This means selected text is passed to link, code, callout and step insertion workflows and the resulting block replaces the selected range rather than being inserted at an unrelated cursor position.

## Contextual table editing

Click a table cell while the editor is editable to open the contextual table toolbar. It can:

- add a row after the active row;
- remove the active row;
- add a column after the active column;
- remove the active column;
- toggle first-row and first-column header modes;
- delete the whole table.

- colour the background of the active cell, its row, its column or the whole table (palette, custom colour or none) when `tableColors` is enabled.

When first-column headers or cell colours are used, WYSIME preserves the table as controlled HTML because standard Markdown tables cannot express them.

## Editing area height and toolbar

By default the editing area grows with its content and the toolbar sticks to the top of the viewport while the page scrolls, so its buttons stay reachable in long documents.

```javascript
// Grow with the content (default). Optionally cap it: beyond maxHeight the area scrolls.
new WYSIMEditor("#a", { heightMode: "grow", maxHeight: "70vh" });

// Fixed height with internal scrolling: the toolbar never leaves the editor.
new WYSIMEditor("#b", { heightMode: "fixed", height: 480 });

// Same, but the user can drag the bottom edge to resize the area.
new WYSIMEditor("#c", { heightMode: "resizable", height: "50vh", minHeight: 200 });

// Below a fixed application header of 64px:
new WYSIMEditor("#d", { stickyOffset: 64 });

// Disable the sticky behaviour entirely:
new WYSIMEditor("#e", { stickyToolbar: false });
```

The mode can be changed at runtime with `editor.setHeightMode(mode, { height, minHeight, maxHeight, stickyToolbar, stickyOffset })`.

The sticky toolbar uses `position: sticky`; it only works if no ancestor of the editor sets `overflow: hidden`, `auto` or `scroll`. Replace a decorative `overflow: hidden` by `overflow: clip` (which does not create a scroll container), or use `fixed` / `resizable`.

## Videos

The video button asks for a link; nothing is uploaded. Accepted sources: YouTube (`watch`, `youtu.be`, `shorts`, `embed`, `live`, with `t=`), Dailymotion (`video/…`, `dai.ly`), Vimeo (including unlisted links) and direct `https` video files (`.mp4`, `.webm`, `.ogg`, `.m4v`) or same-site paths. The link is normalized and stored as:

````markdown
```video
https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s
title: Optional caption
```
````

```javascript
new WYSIMEditor("#content", { videoProviders: ["youtube", "file"] }); // narrow the sources
new WYSIMEditor("#content", { videos: false });                       // disable the feature
```

To display videos outside the editor, render the Markdown then hydrate it:

```javascript
import { markdownToHtml, hydrateVisuals } from "wysime";
article.innerHTML = markdownToHtml(markdown);
await hydrateVisuals(article, { editControls: false });
```

Add the player hosts to your CSP `frame-src` (see [`SECURITY.md`](../SECURITY.md)).

## WYSIWYG and Markdown modes

The two-icon switch at the end of the toolbar toggles between the visual editor and the raw Markdown source, inside the same editing area. Markdown typed in source mode is emitted through `onChange`, `wysime:change` and the synchronized `<textarea>` as you type. Returning to WYSIWYG re-renders the Markdown.

```javascript
const editor = new WYSIMEditor("#content", { initialMode: "markdown" });
editor.setMode("wysiwyg");
editor.host.addEventListener("wysime:modechange", (event) => console.log(event.detail.mode));
```

Hide the switch with `markdownMode: false`. Formatting buttons are disabled in source mode; `insertMarkdown()` inserts at the source caret.

## Text colour and highlighting

The colour menu (toolbar icon "A") applies a text colour or a highlight to the selection, from a palette or a custom colour. Customize the swatches:

```javascript
new WYSIMEditor("#content", {
  colorPalette: ["#111827", "#b91c1c", "#1d4ed8"],
  highlightPalette: ["#fef08a", "#bbf7d0"],
  tablePalette: ["#f3f4f6", "#e0f2fe"]
});
```

`textColors: false` and `tableColors: false` hide the related controls and strip colours from **pasted or dropped** HTML. Colours already present in the Markdown are preserved so that disabling the tools never destroys content.

## Rendering without an editor

The conversion functions are separately exported:

```javascript
import { markdownToHtml, htmlToMarkdown } from "wysime";

const safeHtml = markdownToHtml(markdown);
const markdownAgain = htmlToMarkdown(safeHtml);
```

## CSS customization

Override CSS variables on a container:

```css
.my-editor-theme {
  --wysime-accent: #5b34da;
  --wysime-bg: #ffffff;
  --wysime-surface: #f8f7fc;
  --wysime-border: #ded9ea;
  --wysime-text: #211a2f;
}
```

No JavaScript change is required.

## Equations, charts and diagrams

All three visual capabilities are enabled by default:

```javascript
new WYSIMEditor("#description", {
  equations: true,
  charts: true,
  diagrams: true
});
```

Set a capability to `false` to remove its toolbar action and keep the corresponding Markdown as ordinary source/code during rendering.

The editor loads MathLive, KaTeX, Vega-Embed and Mermaid only when matching content is present. Default runtime URLs are version-pinned jsDelivr ESM modules. For offline deployments, strict Content-Security-Policy environments or private registries, override them:

Since v0.2.4, the equation dialog is centered normally whenever the MathLive virtual keyboard is hidden. When the keyboard becomes visible, WYSIME listens to MathLive keyboard visibility and geometry events, measures the real keyboard height, and docks the equation dialog immediately above it. The keyboard host remains a direct child of the native `<dialog>` only to stay in the browser top layer and remain clickable above the modal backdrop; it is transparent and does not reserve a white spacer in the dialog layout. WYSIME keeps manual keyboard policy and explicitly opens the keyboard when the math field receives focus.

```javascript
new WYSIMEditor("#description", {
  visualRuntime: {
    mathlive: "/vendor/mathlive/mathlive.mjs",
    katex: "/vendor/katex/katex.mjs",
    katexCss: "/vendor/katex/katex.min.css",
    vegaEmbed: "/vendor/vega-embed/index.mjs",
    mermaid: "/vendor/mermaid/mermaid.esm.mjs"
  }
});
```

Chart categories preserve the exact order written in the `chart` data block. WYSIME disables Vega-Lite's default ascending sort for categorical channels; line/area paths and pie sectors also keep source order.

For standalone Markdown rendering, `markdownToHtml()` creates safe visual placeholders. Call `hydrateVisuals()` after inserting that HTML into the DOM:

```javascript
import { markdownToHtml, hydrateVisuals } from "wysime";

container.innerHTML = markdownToHtml(markdown);
await hydrateVisuals(container);
```

The visual DOM is disposable. The original LaTeX, chart DSL or Mermaid source is stored in encoded metadata and is what `htmlToMarkdown()` serializes back to Markdown.
