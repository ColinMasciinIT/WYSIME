# Security policy

## Supported versions

Security fixes are currently applied to the latest `0.x` release while the API stabilizes.

## Reporting a vulnerability

Please do not open a public issue for a suspected security vulnerability. Once the repository is public, prefer a private GitHub Security Advisory. Include:

- a description of the issue;
- minimal reproduction steps;
- affected browser/runtime versions;
- the expected security impact.

## Security design

WYSIME treats generated HTML as untrusted output. Rendering passes through DOMPurify and then through an additional policy that restricts URLs and inline styles. Integrators must still validate uploaded files and generated URLs on their server.

Layers applied by the library:

- **Markdown renderer**: only a small inline HTML subset is interpreted (`<u>`, `<sub>`, `<sup>`, `<span style="color:…">`, `<mark>`); any other tag or attribute stays literal, escaped text.
- **DOMPurify**: tag and attribute allowlists; no `data-*` or ARIA wildcards; editor-shell attributes such as `role` are not accepted in content.
- **Post-policy**: link and image URLs are checked after removing whitespace/control characters that browsers ignore in schemes (`java\tscript:`); `data:` images are limited to base64 PNG/JPEG/GIF/WebP; inline styles are rebuilt from strict patterns (text alignment, image width/alignment, `#rrggbb` colours on `span`/`mark`/`td`/`th`); only checkbox inputs survive; `contenteditable` is reserved for WYSIME visual placeholders; protocol-relative links are treated as external (`target="_blank" rel="noopener noreferrer"`).
- **Editing surface**: pasted and dropped external HTML is sanitized before insertion; CSS lengths passed as options are validated.
- **Visual runtimes**: KaTeX runs with `trust: false` and expansion limits, Mermaid with `securityLevel: "strict"`, charts are built from a data-only DSL (no raw Vega spec, no remote data); error messages are inserted as text.

Integrator checklist:

- validate and re-encode uploaded images on the server; never trust the client MIME type;
- self-host the visual runtimes (`visualRuntime`) if you need Subresource Integrity, an offline deployment or a strict CSP: dynamic `import()` from a CDN cannot carry an SRI hash;
- WYSIME uses inline `style` attributes for alignment, widths and colours; a CSP with `style-src-attr 'none'` will hide them;
- `markdownToHtml(markdown, { sanitize: false })` returns unsanitized HTML and must only be used on trusted input;
- run `npm audit --omit=dev` as part of your release process.

### Video embeds (0.2.7)

- Only YouTube, Dailymotion, Vimeo and direct `https` (or same-site) video files are accepted; `videoProviders` can narrow the list.
- The typed URL is parsed with `URL`, the host must match exactly, the id must match a strict pattern, and the player URL is rebuilt from the id (`www.youtube-nocookie.com/embed/…`, `player.vimeo.com/video/…?dnt=1`, `geo.dailymotion.com/player.html?video=…`).
- `<iframe>` is not in the sanitizer allowlist: players are created with DOM APIs when visuals are hydrated, with `sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"`, `allow="encrypted-media; picture-in-picture; fullscreen"`, `loading="lazy"` and `referrerpolicy="strict-origin-when-cross-origin"`.
- Embedding a third-party player lets that provider see the visitor's IP address and set its own storage; disable `videos` or restrict `videoProviders` if that is not acceptable for your audience.
- CSP: allow `frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://geo.dailymotion.com` and `media-src` for the hosts of your video files.

### Fixed in 0.2.6

- **Stored XSS in chart/diagram error messages** (0.2.0 – 0.2.5): the message of a failing ```` ```chart ```` or ```` ```mermaid ```` block could echo user input and was inserted with `innerHTML`. A Markdown document containing a crafted chart row could execute script when opened in the editor or rendered with `hydrateVisuals()`. Messages are now inserted with `textContent`.
- External HTML dropped into the editor (drag and drop from another page) was inserted by the browser without sanitization; it is now sanitized like a paste.
