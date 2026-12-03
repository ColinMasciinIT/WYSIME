# Editorial Markdown reference

This document describes the Markdown subset intentionally supported by WYSIME 0.1.x.

## Headings

```markdown
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6
```

All six levels are supported since v0.2.6. The style selector also offers **Quote** (`>`) and **Code block** (fenced ```` ``` ````).

## Inline formatting

```markdown
**bold**
*italic*
~~strikethrough~~
`inline code`
<u>underline</u>
H<sub>2</sub>O
m<sup>2</sup>
```

## Lists

```markdown
- Item
- Item

1. First
2. Second
```

Task items:

```markdown
- [ ] Pending
- [x] Done
```

## Blockquotes

```markdown
> Quoted content
```

## Links

```markdown
[OpenAI](https://openai.com)
[Internal](/documentation)
[Anchor](#section)
[Email](mailto:contact@example.com)
[With tooltip](https://example.com "Tooltip")
```

Allowed link schemes are intentionally restricted.

## Images

```markdown
![Alt text](/uploads/image.png)
```

Optional width extension:

```markdown
![Alt text](/uploads/image.png){width=70%}
![Alt text](/uploads/image.png){width=640px}
```

Since v0.2.6 the attribute block also accepts an alignment, and images may carry a tooltip and a link:

```markdown
![Alt text](/uploads/image.png "Tooltip"){width=320px align=center}
[![Alt text](/uploads/image.png){width=40% align=float-right}](/uploads/image-full.png)
```

| Attribute | Values |
| --- | --- |
| `width` | `1%` to `100%`, or `1px` to `4000px`; omit it for the original size |
| `align` | `left` (default), `center`, `right`, `float-left`, `float-right` (text wraps around the image) |

The editor UI defaults inserted images to `60%` width. Click an image to open its toolbar (edit, delete), or double-click it to open the image management dialog directly.

## Videos (v0.2.7)

````markdown
```video
https://www.youtube.com/watch?v=dQw4w9WgXcQ
title: Optional caption
```
````

The first line is the video link (YouTube, Dailymotion, Vimeo or an `https` video file); `title:` is optional. Other Markdown renderers simply show the link as a code block.

## Text colour and highlighting (v0.2.6)

Colours are stored as a minimal, controlled inline HTML subset:

```markdown
A <span style="color:#d92d20">red</span> word.
A <mark style="background-color:#fef08a">highlighted</mark> word.
A plain <mark>highlight</mark> uses the default yellow.
```

Only `#rgb`, `#rrggbb`, `rgb()` and a short list of basic colour names are accepted; values are normalized to `#rrggbb`. Any other attribute or style keeps the tag as literal text.

## Tables

```markdown
| Name | Status |
| --- | --- |
| API | Ready |
| UI | Ready |
```

Tables using row headers, cell background colours or structures that cannot be represented faithfully as simple Markdown are serialized as controlled HTML tables:

```html
<table><thead><tr><th style="background-color:#dbeafe">Name</th></tr></thead><tbody><tr><td style="background-color:#dcfce7">API</td></tr></tbody></table>
```

Only `background-color` with a plain colour is kept on `<th>`/`<td>`.

## Code blocks

````markdown
```javascript
console.log("Hello");
```
````

The language becomes a `language-*` CSS class. Syntax highlighting is deliberately left to the host application.

## Editorial callouts

Information:

```markdown
:::info
Context for the reader.
:::
```

Custom title:

```markdown
:::attention Before you start
Check the prerequisites.
:::
```

Supported names:

- `info`
- `attention`
- `succes` or `success`
- `critique` or `critical`
- `danger`

Nested `:::` blocks are intentionally not supported in 0.1.x.

## Procedures

```markdown
:::steps
1. Open the module
2. Select the item
3. Save
:::
```

Each step may contain multiple lines.

## Controlled alignment

```html
<p style="text-align:center">Centered</p>
<h2 style="text-align:right">Right aligned</h2>
```

Supported values:

- `left`
- `center`
- `right`
- `justify`

Arbitrary CSS is removed by the sanitizer.

## Front matter

A YAML-like front matter block at the very start is removed from visual rendering:

```markdown
---
title: Example
author: Colin Timaxian
---

# Visible content
```

The editor does not interpret these metadata fields.

## Deliberately unsupported

The following are not guaranteed in 0.1.x:

- Markdown footnotes;
- reference-style links;
- definition lists;
- Mermaid rendering;
- LaTeX / MathJax;
- arbitrary HTML;
- arbitrary inline CSS;
- automatic heading anchors;
- full CommonMark/GFM edge-case compatibility.

## Equations (v0.2.0)

Inline equations use dollar delimiters:

```markdown
La relation est $E = mc^2$.
```

Block equations use double-dollar delimiters on dedicated lines:

```markdown
$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$
```

The stored source is LaTeX. WYSIME uses MathLive for visual input and KaTeX for display when `equations` is enabled.

## Data charts (v0.2.0)

WYSIME data charts use a fenced `chart` block. The first line defines the chart type and an optional quoted title. Options such as `unit`, `x`, `y` and `legend` may follow.

````markdown
```chart
bar "Chiffre d'affaires"
unit: €
Janvier: 12000
Février: 15500
Mars: 18200
```
````

Supported types: `bar`, `line`, `area`, `pie`, `scatter`.

Scatter data uses one numeric `x,y` pair per line:

````markdown
```chart
scatter "Mesures"
x: Temps
y: Valeur
1,2
2,4
3,5
```
````

The `chart` DSL is intentionally independent from the Vega-Lite JSON schema. WYSIME converts it to Vega-Lite at render time so stored Markdown remains compact and readable.

## Mermaid diagrams (v0.2.0)

Standard Mermaid source is kept unchanged inside a fenced block:

````markdown
```mermaid
flowchart LR
  A[Début] --> B[Étape]
  B --> C[Fin]
```
````

WYSIME renders the block using Mermaid with strict security mode.
