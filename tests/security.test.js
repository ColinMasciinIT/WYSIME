import { describe, expect, it } from "vitest";
import { sanitizeHtml, isAllowedLinkUrl, isAllowedImageUrl, normalizeColor } from "../src/sanitize.js";
import { markdownToHtml } from "../src/markdown.js";
import { hydrateVisuals } from "../src/visuals.js";
import { WYSIMEditor } from "../src/editor.js";

const failingRuntime = `data:text/javascript,${encodeURIComponent("export default async () => { throw new Error('<img src=x onerror=alert(1)>'); }")}`;

describe("security hardening", () => {
  it("renders chart error messages as text, never as HTML", async () => {
    const root = document.createElement("div");
    root.innerHTML = markdownToHtml("```chart\nbar\n<img src=x onerror=alert(1)>: oops\n```");
    await hydrateVisuals(root, { equations: false, diagrams: false, visualRuntime: { vegaEmbed: failingRuntime } });
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector(".wysime-visual-error-message").textContent).toContain("<img");
  });

  it("renders diagram error messages as text, never as HTML", async () => {
    const mermaid = `data:text/javascript,${encodeURIComponent("export default { initialize() {}, async render() { throw new Error('<img src=x onerror=alert(1)>'); } }")}`;
    const root = document.createElement("div");
    root.innerHTML = markdownToHtml("```mermaid\nflowchart LR\n```");
    await hydrateVisuals(root, { equations: false, charts: false, visualRuntime: { mermaid } });
    expect(root.querySelector("img")).toBeNull();
    expect(root.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("removes scripts, event handlers and dangerous URLs", () => {
    const html = sanitizeHtml('<p onclick="x()">a<script>alert(1)</script><a href="javascript:alert(1)">l</a><img src="javascript:alert(1)"><a href="java\tscript:alert(1)">t</a></p>');
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript");
    expect(html).not.toContain("<img");
  });

  it("ignores control characters hidden in URL schemes", () => {
    expect(isAllowedLinkUrl("java\nscript:alert(1)")).toBe(false);
    expect(isAllowedLinkUrl(" javascript:alert(1)")).toBe(false);
    expect(isAllowedImageUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isAllowedImageUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
  });

  it("keeps only checkbox inputs and strips editor-only attributes from content", () => {
    const html = sanitizeHtml('<p contenteditable="false" role="textbox">x<input type="text" value="a"><input type="image" src="https://e/x.png"><input type="checkbox" checked name="n"></p><span data-wysime-kind="math" data-wysime-source="x" contenteditable="true">m</span>');
    expect(html).not.toContain('type="text"');
    expect(html).not.toContain('type="image"');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain("role=");
    expect(html).not.toContain("name=");
    expect(html).toContain('<p>x');
    expect(html).toContain('data-wysime-kind="math" data-wysime-source="x" contenteditable="false"');
  });

  it("allows only strict colours and layout styles", () => {
    const html = sanitizeHtml('<span style="color:red;position:fixed;background-image:url(https://e/x)">a</span><mark style="background-color:rgb(255, 0, 0)">b</mark><td style="background-color:#zzzzzz">c</td><img src="/a.png" style="width:9999px;float:left;position:absolute">');
    expect(html).toContain('<span style="color:#ff0000">a</span>');
    expect(html).toContain('<mark style="background-color:#ff0000">b</mark>');
    expect(html).not.toContain("position");
    expect(html).not.toContain("url(");
    expect(html).toContain('style="float:left;margin-right:1em"');
    expect(normalizeColor("expression(alert(1))")).toBeNull();
    expect(normalizeColor("#ABC")).toBe("#aabbcc");
  });

  it("marks protocol-relative links as external", () => {
    const html = sanitizeHtml('<a href="//example.com">x</a>');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });

  it("keeps untrusted inline HTML in Markdown as text", () => {
    const html = markdownToHtml('<span style="color:#f00" onclick="x()">a</span> <span style="color:expression(x)">b</span> <iframe src="https://e"></iframe>');
    const root = document.createElement("div");
    root.innerHTML = html;
    expect(root.querySelector("[onclick]")).toBeNull();
    expect(root.querySelector("iframe")).toBeNull();
    expect(root.querySelector("span")).toBeNull();
    expect(html).toContain("&lt;span");
  });

  it("sanitizes external HTML dropped into the editor", () => {
    document.body.innerHTML = '<textarea id="source">Texte</textarea>';
    const editor = new WYSIMEditor("#source");
    const event = new Event("drop", { bubbles: true, cancelable: true });
    event.dataTransfer = { files: [], items: [], getData: (type) => (type === "text/html" ? '<img src=x onerror="alert(1)"><b>gras</b>' : "") };
    editor.editor.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(editor.editor.innerHTML).not.toContain("onerror");
    expect(editor.getMarkdown()).toContain("**gras**");
    editor.destroy();
  });
});
