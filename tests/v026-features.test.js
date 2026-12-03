import { describe, expect, it, vi } from "vitest";
import { WYSIMEditor } from "../src/editor.js";
import { markdownToHtml } from "../src/markdown.js";
import { htmlToMarkdown } from "../src/html-to-markdown.js";
import { splitChartSource } from "../src/visuals.js";
import { openImagePropertiesDialog, openVisualDialog } from "../src/dialogs.js";

function selectText(root, text) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const index = node.textContent.indexOf(text);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + text.length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    root.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    return range;
  }
  throw new Error(`Text not found: ${text}`);
}

function press(button) {
  button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  button.click();
}

async function nextTick() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("v0.2.6 layout", () => {
  it("grows by default with a sticky toolbar", () => {
    document.body.innerHTML = '<textarea id="source"></textarea>';
    const editor = new WYSIMEditor("#source");
    expect(editor.host.classList.contains("wysime-height-grow")).toBe(true);
    expect(editor.host.classList.contains("wysime-sticky-toolbar")).toBe(true);
    expect(editor.content.contains(editor.editor)).toBe(true);
    expect(editor.content.contains(editor.toolbar)).toBe(false);
    editor.destroy();
  });

  it("supports fixed and resizable heights with internal scrolling", () => {
    document.body.innerHTML = '<textarea id="source"></textarea>';
    const editor = new WYSIMEditor("#source", { heightMode: "fixed", height: 360, stickyOffset: "64px" });
    expect(editor.host.classList.contains("wysime-height-fixed")).toBe(true);
    expect(editor.host.style.getPropertyValue("--wysime-height")).toBe("360px");
    expect(editor.host.style.getPropertyValue("--wysime-sticky-offset")).toBe("64px");

    editor.setHeightMode("resizable", { height: "50vh" });
    expect(editor.host.classList.contains("wysime-height-resizable")).toBe(true);
    expect(editor.host.classList.contains("wysime-height-fixed")).toBe(false);
    expect(editor.host.style.getPropertyValue("--wysime-height")).toBe("50vh");

    editor.setHeightMode("grow", { maxHeight: "600px" });
    expect(editor.host.classList.contains("wysime-has-max-height")).toBe(true);
    editor.destroy();
  });

  it("rejects unsafe CSS lengths", () => {
    document.body.innerHTML = '<textarea id="source"></textarea>';
    const editor = new WYSIMEditor("#source", { heightMode: "fixed", height: "1px;background:url(https://evil)" });
    expect(editor.host.style.getPropertyValue("--wysime-height")).toBe("420px");
    editor.destroy();
  });

  it("can start in Markdown mode and ignores formatting actions there", () => {
    document.body.innerHTML = '<textarea id="source">Texte</textarea>';
    const editor = new WYSIMEditor("#source", { initialMode: "markdown" });
    expect(editor.getMode()).toBe("markdown");
    expect(editor.host.classList.contains("wysime-mode-markdown")).toBe(true);
    press(editor.toolbar.querySelector('[data-inline="strong"]'));
    expect(editor.getMarkdown()).toBe("Texte");
    editor.insertMarkdown(" **plus**");
    expect(editor.getMarkdown()).toContain("**plus**");
    editor.setReadOnly(true);
    expect(editor.getMode()).toBe("wysiwyg");
    editor.destroy();
  });
});

describe("v0.2.6 text styles", () => {
  it("offers six heading levels and round-trips H5/H6", () => {
    document.body.innerHTML = '<textarea id="source">##### Cinq\n\n###### Six</textarea>';
    const editor = new WYSIMEditor("#source");
    const values = Array.from(editor.toolbar.querySelectorAll("[data-block-style] option")).map((option) => option.value);
    expect(values).toEqual(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);
    expect(editor.editor.querySelector("h5").textContent).toBe("Cinq");
    expect(editor.editor.querySelector("h6").textContent).toBe("Six");
    expect(editor.getMarkdown()).toBe("##### Cinq\n\n###### Six");
    editor.destroy();
  });

  it("applies H6 and the code block style from the style select", () => {
    document.body.innerHTML = '<textarea id="source">Premier\n\nSecond</textarea>';
    const editor = new WYSIMEditor("#source");
    const select = editor.toolbar.querySelector("[data-block-style]");

    selectText(editor.editor, "Premier");
    select.value = "H6";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(editor.getMarkdown()).toContain("###### Premier");

    selectText(editor.editor, "Second");
    select.value = "PRE";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(editor.getMarkdown()).toContain("```\nSecond\n```");

    selectText(editor.editor, "Second");
    select.value = "P";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(editor.editor.querySelector("pre")).toBeNull();
    expect(editor.getMarkdown()).toBe("###### Premier\n\nSecond");
    editor.destroy();
  });

  it("reflects the current block and inline state in the toolbar", () => {
    document.body.innerHTML = '<textarea id="source">### Titre **gras**</textarea>';
    const editor = new WYSIMEditor("#source");
    const range = selectText(editor.editor, "gras");
    editor.updateToolbarState(range);
    expect(editor.toolbar.querySelector("[data-block-style]").value).toBe("H3");
    expect(editor.toolbar.querySelector('[data-inline="strong"]').getAttribute("aria-pressed")).toBe("true");
    expect(editor.toolbar.querySelector('[data-inline="em"]').getAttribute("aria-pressed")).toBe("false");
    editor.destroy();
  });
});

describe("v0.2.6 text colour and highlight", () => {
  it("applies a text colour and a highlight from the colour menu", () => {
    document.body.innerHTML = '<textarea id="source">Avant cible après</textarea>';
    const editor = new WYSIMEditor("#source");
    const menu = editor.toolbar.querySelector("[data-color-menu]");
    expect(menu.querySelector("summary svg")).not.toBeNull();

    selectText(editor.editor, "cible");
    press(menu.querySelector('[data-color-kind="color"][data-color="#d92d20"]'));
    expect(editor.getMarkdown()).toBe('Avant <span style="color:#d92d20">cible</span> après');

    selectText(editor.editor, "cible");
    press(menu.querySelector('[data-color-kind="highlight"][data-color="#fef08a"]'));
    expect(editor.getMarkdown()).toBe('Avant <mark style="background-color:#fef08a"><span style="color:#d92d20">cible</span></mark> après');

    selectText(editor.editor, "cible");
    press(menu.querySelector('[data-color-kind="color"][data-color=""]'));
    expect(editor.getMarkdown()).toBe('Avant <mark style="background-color:#fef08a">cible</mark> après');
    editor.destroy();
  });

  it("recolours part of an already coloured span without nesting colours", () => {
    document.body.innerHTML = '<textarea id="source"><span style="color:#315efb">un deux trois</span></textarea>';
    const editor = new WYSIMEditor("#source");
    selectText(editor.editor, "deux");
    editor.applyColor("color", "#16a34a");
    expect(editor.getMarkdown()).toBe('<span style="color:#315efb">un </span><span style="color:#16a34a">deux</span><span style="color:#315efb"> trois</span>');
    editor.destroy();
  });

  it("colours a selection that spans several paragraphs block by block", () => {
    document.body.innerHTML = '<textarea id="source">Alpha\n\nBeta</textarea>';
    const editor = new WYSIMEditor("#source");
    const paragraphs = editor.editor.querySelectorAll("p");
    const range = document.createRange();
    range.setStart(paragraphs[0].firstChild, 2);
    range.setEnd(paragraphs[1].firstChild, 2);
    editor.applyColor("highlight", "#bbf7d0", range);
    expect(editor.editor.querySelectorAll("p").length).toBe(2);
    expect(editor.getMarkdown()).toBe('Al<mark style="background-color:#bbf7d0">pha</mark>\n\n<mark style="background-color:#bbf7d0">Be</mark>ta');
    editor.destroy();
  });

  it("clears colours with the clear formatting action", () => {
    document.body.innerHTML = '<textarea id="source"><span style="color:#d92d20">rouge</span></textarea>';
    const editor = new WYSIMEditor("#source");
    selectText(editor.editor, "rouge");
    press(editor.toolbar.querySelector("[data-remove-format]"));
    expect(editor.getMarkdown()).toBe("rouge");
    editor.destroy();
  });

  it("can disable the colour tools and strips pasted colours", () => {
    document.body.innerHTML = '<textarea id="source">x</textarea>';
    const editor = new WYSIMEditor("#source", { textColors: false });
    expect(editor.toolbar.querySelector("[data-color-menu]")).toBeNull();
    const event = new Event("paste", { bubbles: true, cancelable: true });
    event.clipboardData = { getData: (type) => (type === "text/html" ? '<span style="color:#ff0000">collé</span>' : "collé") };
    selectText(editor.editor, "x");
    editor.editor.dispatchEvent(event);
    expect(editor.getMarkdown()).toBe("collé");
    editor.destroy();
  });

  it("parses and serializes colours in Markdown", () => {
    const html = markdownToHtml('Un <span style="color:#F00">**rouge**</span> et <mark>jaune</mark>.');
    expect(html).toContain('<span style="color:#ff0000"><strong>rouge</strong></span>');
    expect(html).toContain("<mark>jaune</mark>");
    expect(htmlToMarkdown(html)).toBe('Un <span style="color:#ff0000">**rouge**</span> et <mark>jaune</mark>.');
  });
});

describe("v0.2.6 table background colours", () => {
  it("colours a cell, a row, a column or the whole table and keeps it in Markdown", () => {
    document.body.innerHTML = '<textarea id="source">| A | B |\n| --- | --- |\n| 1 | 2 |</textarea>';
    const editor = new WYSIMEditor("#source");
    const table = editor.editor.querySelector("table");
    table.querySelector("tbody td").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const popover = document.querySelector(".wysime-table-popover");
    const backgroundButton = popover.querySelector('[data-table-action="background"]');
    expect(backgroundButton.querySelector("svg")).not.toBeNull();
    backgroundButton.click();
    expect(popover.querySelector("[data-table-color-panel]").classList.contains("wysime-hidden")).toBe(false);

    popover.querySelector('[data-table-color="#dcfce7"]').click();
    expect(table.querySelector("tbody td").style.backgroundColor).not.toBe("");
    let markdown = editor.getMarkdown();
    expect(markdown).toContain("<table>");
    expect(markdown).toContain('<td style="background-color:#dcfce7">1</td>');
    expect(markdown).not.toContain("data-wysime-active-cell");

    popover.querySelector("[data-table-color-scope]").value = "row";
    popover.querySelector('[data-table-color="#fee2e2"]').click();
    expect(Array.from(table.rows[1].cells).every((cell) => cell.style.backgroundColor)).toBe(true);

    popover.querySelector("[data-table-color-scope]").value = "column";
    popover.querySelector('[data-table-color="#dbeafe"]').click();
    expect(editor.getMarkdown()).toContain('<th style="background-color:#dbeafe">A</th>');

    popover.querySelector("[data-table-color-scope]").value = "table";
    popover.querySelector('[data-table-color=""]').click();
    markdown = editor.getMarkdown();
    expect(markdown).toBe("| A | B |\n| --- | --- |\n| 1 | 2 |");

    const reloaded = markdownToHtml('<table><thead><tr><th style="background-color:#fef9c3">A</th></tr></thead><tbody><tr><td style="background:url(x);background-color:#123456">1</td></tr></tbody></table>');
    expect(reloaded).toContain('<th style="background-color:#fef9c3">A</th>');
    expect(reloaded).toContain('<td style="background-color:#123456">1</td>');
    editor.destroy();
  });

  it("can disable table colours", () => {
    document.body.innerHTML = '<textarea id="source">| A |\n| --- |\n| 1 |</textarea>';
    const editor = new WYSIMEditor("#source", { tableColors: false });
    editor.editor.querySelector("td").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.querySelector('.wysime-table-popover [data-table-action="background"]')).toBeNull();
    editor.destroy();
  });
});

describe("v0.2.6 images", () => {
  it("round-trips width, alignment, title and link", () => {
    const markdown = '[![Logo](https://example.com/logo.png "Le logo"){width=320px align=center}](https://example.com)';
    const html = markdownToHtml(markdown);
    expect(html).toContain('style="width:320px;height:auto;margin-left:auto;margin-right:auto"');
    expect(htmlToMarkdown(html)).toBe(markdown);
    expect(htmlToMarkdown(markdownToHtml("![a](/a.png){width=50%}"))).toBe("![a](/a.png){width=50%}");
    expect(htmlToMarkdown(markdownToHtml("![a](/a.png){align=float-right}"))).toBe("![a](/a.png){align=float-right}");
  });

  it("opens a management popover on click and applies dialog results", async () => {
    document.body.innerHTML = '<textarea id="source">![Photo](https://example.com/p.png){width=60%}</textarea>';
    const imageDialog = vi.fn(async () => ({
      alt: "Nouvelle", title: "Infobulle", width: "480px", align: "float-left", href: "https://example.com/full", src: "https://example.com/p2.png"
    }));
    const editor = new WYSIMEditor("#source", { imageDialog });
    const image = editor.editor.querySelector("img");
    image.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const popover = document.querySelector(".wysime-image-popover");
    expect(popover).not.toBeNull();
    expect(image.hasAttribute("data-wysime-active-image")).toBe(true);

    popover.querySelector('[data-image-action="edit"]').click();
    await nextTick();
    expect(imageDialog).toHaveBeenCalled();
    expect(editor.getMarkdown()).toBe('[![Nouvelle](https://example.com/p2.png "Infobulle"){width=480px align=float-left}](https://example.com/full)');
    expect(editor.getMarkdown()).not.toContain("data-wysime");
    editor.destroy();
  });

  it("deletes an image from its popover", () => {
    document.body.innerHTML = '<textarea id="source">Texte ![x](/x.png)</textarea>';
    const editor = new WYSIMEditor("#source");
    editor.editor.querySelector("img").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document.querySelector('.wysime-image-popover [data-image-action="delete"]').click();
    expect(editor.editor.querySelector("img")).toBeNull();
    expect(document.querySelector(".wysime-image-popover")).toBeNull();
    editor.destroy();
  });

  it("validates sizes in the built-in image dialog", async () => {
    document.body.innerHTML = '<p><img src="https://example.com/i.png" alt="i" style="width:50%;height:auto"></p>';
    const image = document.querySelector("img");
    const promise = openImagePropertiesDialog(image, { locale: "fr" });
    await nextTick();
    const dialog = document.querySelector(".wysime-image-dialog");
    expect(dialog.querySelector("[data-size-mode]").value).toBe("percent");
    expect(dialog.querySelector("[data-width-value]").value).toBe("50");

    dialog.querySelector("[data-width-value]").value = "250";
    dialog.querySelector("[data-confirm]").click();
    expect(document.querySelector(".wysime-image-dialog")).not.toBeNull();
    expect(dialog.querySelector("[data-dialog-error]").classList.contains("wysime-hidden")).toBe(false);

    dialog.querySelector("[data-size-mode]").value = "pixels";
    dialog.querySelector("[data-width-value]").value = "250";
    dialog.querySelector("[data-align]").value = "right";
    dialog.querySelector("[data-link]").value = "javascript:alert(1)";
    dialog.querySelector("[data-confirm]").click();
    expect(document.querySelector(".wysime-image-dialog")).not.toBeNull();

    dialog.querySelector("[data-link]").value = "";
    dialog.querySelector("[data-confirm]").click();
    const result = await promise;
    expect(result).toMatchObject({ width: "250px", align: "right", href: "", alt: "i" });
  });
});

describe("v0.2.6 chart and diagram editing", () => {
  it("splits a chart source back into dialog fields", () => {
    expect(splitChartSource('line "Ventes"\nunit: €\nJan: 1\nFév: 2')).toEqual({ type: "line", title: "Ventes", unit: "€", data: "Jan: 1\nFév: 2" });
  });

  it("pre-fills the visual dialog in edit mode", async () => {
    document.body.innerHTML = "";
    const promise = openVisualDialog({ locale: "fr", initial: { kind: "chart", source: 'pie "Parts"\nA: 1\nB: 2' }, mode: "edit", visualRuntime: { vegaEmbed: "data:text/javascript,export default async () => {}" } });
    await nextTick();
    const dialog = document.querySelector(".wysime-visual-dialog");
    expect(dialog.querySelector("h2").textContent).toBe("Modifier le graphique ou diagramme");
    expect(dialog.querySelector("[data-chart-type]").value).toBe("pie");
    expect(dialog.querySelector("[data-chart-title]").value).toBe("Parts");
    expect(dialog.querySelector("[data-chart-data]").value).toBe("A: 1\nB: 2");
    dialog.querySelector("[data-chart-data]").value = "A: 3\nB: 4";
    dialog.querySelector("[data-confirm]").click();
    expect(await promise).toEqual({ kind: "chart", source: 'pie "Parts"\nA: 3\nB: 4' });
  });

  it("shows a pencil on charts and diagrams that reopens the dialog", async () => {
    document.body.innerHTML = '<textarea id="source">```chart\nbar\nA: 1\n```\n\n```mermaid\nflowchart LR\n  A --> B\n```</textarea>';
    const vega = `data:text/javascript,${encodeURIComponent("export default async (node) => { node.innerHTML = '<svg></svg>'; }")}`;
    const mermaid = `data:text/javascript,${encodeURIComponent("export default { initialize() {}, async render() { return { svg: '<svg></svg>' }; } }")}`;
    const visualDialog = vi.fn(async ({ initial }) => ({ kind: initial.kind, source: initial.kind === "chart" ? "line\nA: 2" : "flowchart TD\n  X --> Y" }));
    const editor = new WYSIMEditor("#source", { visualDialog, visualRuntime: { vegaEmbed: vega, mermaid } });
    await editor.hydrateVisuals();

    const chartButton = editor.editor.querySelector('[data-wysime-kind="chart"] [data-wysime-edit-visual]');
    const diagramButton = editor.editor.querySelector('[data-wysime-kind="mermaid"] [data-wysime-edit-visual]');
    expect(chartButton).not.toBeNull();
    expect(diagramButton).not.toBeNull();
    expect(chartButton.getAttribute("aria-label")).toBe("Modifier le graphique");
    expect(editor.getHtml()).not.toContain("data-wysime-edit-visual");

    chartButton.click();
    await vi.waitFor(() => expect(editor.getMarkdown()).toContain("```chart\nline\nA: 2\n```"));
    expect(visualDialog.mock.calls[0][0]).toMatchObject({ mode: "edit", initial: { kind: "chart", source: "bar\nA: 1" } });

    editor.editor.querySelector('[data-wysime-kind="mermaid"] [data-wysime-edit-visual]').click();
    await vi.waitFor(() => expect(editor.getMarkdown()).toContain("```mermaid\nflowchart TD\n  X --> Y\n```"));
    editor.destroy();
  });
});
