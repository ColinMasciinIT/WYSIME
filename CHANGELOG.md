# Changelog

All notable WYSIME releases are documented in this file.

## [0.2.7] - 2026-11-19

### Security

- Harden block conversion and video fallbacks with explicit DOM construction, restrict player URLs, and construct the toolbar without interpolating library input into HTML.
- Remove ambiguous regular-expression repetitions from image layout metadata and colour parsing.
- Add regression tests for literal text, malformed metadata, long colour inputs, video URLs and editor initialization.

### Fixed

- **Equations, charts and diagrams disappeared after switching to Markdown mode and back.** Controlled HTML tables are written on a single line (tables with cell colours or header columns), but the parser only looked for `</table>` from the next line on, so the table swallowed the rest of the document, which was then shown as raw text. A table now ends on the first line that closes it, including its opening line, and a table without `</table>` can no longer swallow the document.
- When returning to WYSIWYG, the editing area is shown again before visuals are re-rendered, so size-aware renderers (Vega `container` width, Mermaid) measure the real layout.
- Demo: the example equation used `\frac` inside a JavaScript template literal (read as a form feed); it now renders correctly.

### Added

- **Video player** (no upload, links only): toolbar button with its own icon and a dialog that recognizes YouTube, Dailymotion, Vimeo and direct `https` video files (`.mp4`, `.webm`, `.ogg`, `.m4v`, or same-site paths). Stored in Markdown as a fenced block:

  ````markdown
  ```video
  https://www.youtube.com/watch?v=dQw4w9WgXcQ
  title: Optional title
  ```
  ````

  Options `videos` and `videoProviders`, hook `videoDialog`, pencil control to edit an existing video, exports `resolveVideoUrl()`, `parseVideoSource()`, `buildVideoSource()`, `hydrateVideos()` and `VIDEO_PROVIDERS`.

### Security

- Video embeds never reuse the URL typed by the user: the provider and the video id are validated with strict patterns and the player URL is rebuilt (`youtube-nocookie.com`, `player.vimeo.com?dnt=1`, `geo.dailymotion.com`). Look-alike domains, other schemes and malformed ids are rejected.
- Players are created with DOM APIs at render time; `<iframe>` is still refused by the sanitizer. Iframes are sandboxed (no top navigation, no forms), lazy-loaded, limited to `encrypted-media; picture-in-picture; fullscreen`, with `strict-origin-when-cross-origin` referrers.
- `getHtml()` exports videos as a plain link fallback; hosts render players with `hydrateVisuals()` / `hydrateVideos()`.

## [0.2.6] - 2026-11-18

### Added

- **WYSIWYG / Markdown switch**: the generated Markdown is no longer shown in a modal. A two-icon switch (each mode has its own SVG icon) toggles the editing area between the visual editor and an editable Markdown source. Changes typed in source mode are emitted live. New options `markdownMode` and `initialMode`, new methods `setMode()`, `getMode()`, `toggleMode()` and event `wysime:modechange`.
- **Height modes**: `heightMode: "grow" | "fixed" | "resizable"` with `height`, `minHeight` and `maxHeight`. In `fixed` and `resizable` modes the content scrolls inside the editor; `resizable` adds a drag handle. Runtime method `setHeightMode()`.
- **Always-reachable toolbar**: the toolbar is sticky while the page scrolls (`stickyToolbar`, `stickyOffset` for fixed host headers).
- **Text colour and highlighting** with its own toolbar icon, palettes (`colorPalette`, `highlightPalette`) and a custom colour picker; stored as `<span style="color:#…">` and `<mark style="background-color:#…">`. Option `textColors`.
- **Table background colours** for a cell, a row, a column or the whole table, from a new table-toolbar button with its own icon. Option `tableColors`, palette `tablePalette`.
- **Text styles**: Heading 5, Heading 6 and Code block in the style selector; the selector and the B/I/U buttons now reflect the style at the caret.
- **Image management**: clicking an image opens a small toolbar (edit, delete); the image dialog now handles alternative text, tooltip, width in % or px or original size (with presets), alignment and text wrapping, an optional link and the image URL, with a preview and validation. Markdown: `{width=… align=…}` and `![alt](src "title")`. New `imageDialog` hook.
- `normalizeColor()`, `splitChartSource()` and the default palettes are exported.

### Fixed

- Charts and diagrams now show a pencil button to edit them; the chart/diagram dialog opens pre-filled (`mode: "edit"`).
- Removing or recolouring formatting now includes inline wrappers that exactly match the selection.
- Nested controlled inline HTML (`<sub><u>…</u></sub>`, images inside links) no longer loses inner content during Markdown rendering.
- Equations, charts and diagrams keep their edit button when their runtime fails to load.
- Mobile: the "more tools" toggle stays visible when the toolbar is collapsed.

### Security

- Fixed a stored XSS: chart and diagram error messages, which can echo user input, were inserted with `innerHTML`. They are now inserted as text.
- External HTML dropped into the editor is sanitized like a paste instead of being inserted by the browser.
- URL checks ignore whitespace and control characters hidden in schemes; `data:` images must be strict base64.
- Only checkbox inputs are kept in content; `contenteditable` is reserved for WYSIME visual placeholders; `role`/`aria-multiline` and ARIA wildcards are no longer accepted in content.
- Inline styles are rebuilt from strict patterns; colours are normalized to `#rrggbb`.
- Protocol-relative links are treated as external (`noopener noreferrer`).
- Callout types and visual kinds are whitelisted before rendering; CSS lengths passed as options are validated.
- KaTeX rendering uses `maxSize`/`maxExpand` limits.

### Changed

- The toolbar `markdown-preview` button is replaced by the mode switch. `openMarkdownPreviewDialog()` is still exported for hosts that used it directly.
- Pasted HTML now keeps text colours and cell backgrounds when `textColors` / `tableColors` are enabled.

## [0.2.5] - 2026-10-02

### Fixed

- Stabilized the asynchronous MathLive equation dialog test in GitHub Actions.
- Replaced timing-dependent assertions with deterministic asynchronous waiting using `vi.waitFor`.
- GitHub Actions matrix jobs now use `fail-fast: false` so Node.js 20 and Node.js 22 complete independently.

### Changed

- Improved CI reliability for the equation dialog tests.

## 0.2.4 - 2026-10-02

### Fixes

- Rework the MathLive equation dialog layout so it is centered normally when the virtual keyboard is hidden and docks immediately above the keyboard only while the keyboard is visible.
- Use MathLive `virtual-keyboard-toggle` and `geometrychange` events to track visibility and the keyboard's real height instead of permanently reserving half of the viewport.
- Remove the white spacer above the virtual keyboard by making the keyboard host/mount transparent and sizing the docking offset from the keyboard geometry.

## 0.2.3 - 2026-10-02

### Fixes

- Move the MathLive virtual keyboard out of the equation card flow and render it as a fixed panel occupying the lower half of the viewport.
- Keep the equation dialog constrained to the upper half of the viewport while the keyboard is visible, with an independently scrollable dialog body when needed.
- Keep the keyboard host inside the native dialog top layer so it remains clickable above the modal backdrop without overlapping the equation card.

## 0.2.2 - 2026-10-02

### Fixes

- Preserve data categories in the exact order written in the `chart` data input instead of letting Vega-Lite apply its default ascending sort. Line/area paths and pie sectors also retain source order.
- Restore the MathLive virtual keyboard on desktop by using manual keyboard policy and explicitly showing it when the math field is focused, while keeping the keyboard mounted inside the equation modal.

## 0.2.1 - 2026-10-02

### Fixes

- Enlarged the equation dialog and attached the MathLive virtual keyboard to a container inside the native modal so it remains usable above the dialog top layer.
- Added a pencil edit control to rendered block equations; existing LaTeX and display mode are restored when reopening the equation editor.
- Enlarged the chart/diagram dialog and hardened its responsive grid sizing so inputs no longer overflow the modal.
- Internal equation edit controls are excluded from `getHtml()` output and do not affect Markdown serialization.

## 0.2.0 - 2026-10-02

### Features

- Added equation insertion with a dedicated SVG toolbar icon. MathLive provides visual input, LaTeX remains the canonical Markdown representation, and KaTeX renders the result.
- Added inline math with `$...$` and block math with `$$...$$`.
- Added configurable `equations`, `charts` and `diagrams` feature flags, enabled by default.
- Added data charts through a human-readable fenced `chart` DSL rendered by Vega-Lite/Vega-Embed.
- Added bar, line, area, pie and scatter chart types.
- Added Mermaid fenced blocks with a dedicated chart/diagram SVG toolbar icon and insertion interface with live preview.
- Added on-demand visual runtime loading with overridable URLs for MathLive, KaTeX, Vega-Embed and Mermaid.
- Added lossless HTML-to-Markdown serialization for equations, charts and diagrams after visual hydration.
- Added TypeScript declarations and public helpers for visual runtime hydration and natural chart parsing.

### Security

- Mermaid is initialized with `securityLevel: "strict"`.
- KaTeX rendering uses `trust: false`.
- Visual source definitions are URI-encoded and pass through the existing DOMPurify pipeline.

## 0.1.1 - 2026-09-30

### Features

- Added a toolbar button with a dedicated SVG icon to inspect the generated Markdown in a read-only modal.

## 0.1.0 - 2026-09-28

### Features

- Framework-free Markdown WYSIWYG editor built with Vanilla JavaScript and `contenteditable`.
- Markdown-first storage with Markdown-to-HTML rendering and HTML-to-Markdown serialization.
- Headings, bold, italic, underline, strikethrough, subscript, superscript and inline code.
- Bulleted lists, numbered lists, task items and blockquotes.
- Links, fenced code blocks and editable tables.
- Contextual table controls to add or remove rows and columns, delete a table, and configure first-row/first-column headers.
- Image upload adapter, drag-and-drop support, image width metadata and image property editing.
- Editorial callouts (`:::info`, `:::attention`, `:::succes`, `:::critique`, `:::danger`).
- Step-by-step procedure blocks (`:::steps`).
- Controlled text alignment.
- HTML sanitization through DOMPurify.
- Selection-aware toolbar actions: formatting and block actions apply to the selected content.
- Toggleable inline formatting: clicking bold, italic, underline, strikethrough, subscript, superscript or inline code again removes that modifier from the selected text.
- French and English editor interface through the `locale` option.
- Bilingual French/English interactive demo.
- Read-only mode, change callbacks and the `wysime:change` DOM event.
- TypeScript declarations for the public API.
