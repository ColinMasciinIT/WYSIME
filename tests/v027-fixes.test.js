import { describe, expect, it, vi } from "vitest";
import { WYSIMEditor } from "../src/editor.js";
import { markdownToHtml } from "../src/markdown.js";
import { htmlToMarkdown } from "../src/html-to-markdown.js";
import { sanitizeHtml } from "../src/sanitize.js";
import { resolveVideoUrl, parseStartTime, hydrateVideos, buildVideoSource, parseVideoSource } from "../src/video.js";
import { openVideoDialog } from "../src/dialogs.js";

const VISUAL_MARKDOWN = [
  '<table><thead><tr><th style="background-color:#dbeafe">A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>',
  "",
  "Inline $x^2$.",
  "",
  "$$",
  "\\frac{a}{b}",
  "$$",
  "",
  "```chart",
  "bar",
  "A: 1",
  "```",
  "",
  "```mermaid",
  "flowchart LR",
  "  A --> B",
  "```",
  "",
  "Fin."
].join("\n");

async function nextTick() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("v0.2.7 – visuals survive the Markdown mode", () => {
  it("parses a one-line HTML table without swallowing the rest of the document", () => {
    const html = markdownToHtml(VISUAL_MARKDOWN);
    const root = document.createElement("div");
    root.innerHTML = html;
    expect(root.querySelectorAll("table").length).toBe(1);
    expect(root.querySelectorAll('[data-wysime-kind="math"]').length).toBe(2);
    expect(root.querySelector('[data-wysime-kind="chart"]')).not.toBeNull();
    expect(root.querySelector('[data-wysime-kind="mermaid"]')).not.toBeNull();
    expect(root.textContent).not.toContain("```");
  });

  it("keeps a multi-line HTML table and never swallows the document when </table> is missing", () => {
    const multi = markdownToHtml("<table>\n<tr><td>a</td></tr>\n</table>\n\nAprès");
    expect(multi).toContain("<td>a</td>");
    expect(multi).toContain("<p>Après</p>");
    const broken = markdownToHtml("<table><tr><td>a</td></tr>\n\n## Titre\n\n$$\nx\n$$");
    expect(broken).toContain("<h2>Titre</h2>");
    expect(broken).toContain('data-wysime-kind="math"');
  });

  it("keeps equations, charts and diagrams after a WYSIWYG → Markdown → WYSIWYG round trip", () => {
    document.body.innerHTML = '<textarea id="source"></textarea>';
    const editor = new WYSIMEditor("#source", { equations: true });
    editor.setMarkdown(VISUAL_MARKDOWN, { emit: false });
    const before = editor.getMarkdown();

    editor.setMode("markdown");
    expect(editor.markdownSource.value).toBe(before);
    expect(editor.markdownSource.value).toContain("```chart");
    expect(editor.markdownSource.value).toContain("$$\n\\frac{a}{b}\n$$");

    editor.setMode("wysiwyg");
    expect(editor.editor.querySelectorAll('[data-wysime-kind="math"]').length).toBe(2);
    expect(editor.editor.querySelector('[data-wysime-kind="chart"]')).not.toBeNull();
    expect(editor.editor.querySelector('[data-wysime-kind="mermaid"]')).not.toBeNull();
    expect(editor.editor.classList.contains("wysime-hidden")).toBe(false);
    expect(editor.getMarkdown()).toBe(before);
    editor.destroy();
  });

  it("re-renders visuals only once the editor is visible again", () => {
    document.body.innerHTML = '<textarea id="source">Texte</textarea>';
    const editor = new WYSIMEditor("#source");
    editor.setMode("markdown");
    let hiddenDuringRender = null;
    const original = editor.renderMarkdown.bind(editor);
    editor.renderMarkdown = (markdown) => {
      hiddenDuringRender = editor.editor.classList.contains("wysime-hidden");
      original(markdown);
    };
    editor.setMode("wysiwyg");
    expect(hiddenDuringRender).toBe(false);
    editor.destroy();
  });
});

describe("v0.2.7 – video URL resolution", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=tracking&t=1m30s", "youtube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90"],
    ["https://m.youtube.com/shorts/dQw4w9WgXcQ", "youtube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ?start=42", "youtube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42"],
    ["https://www.dailymotion.com/video/x8abc12_un-titre", "dailymotion", "https://geo.dailymotion.com/player.html?video=x8abc12"],
    ["https://dai.ly/x8abc12", "dailymotion", "https://geo.dailymotion.com/player.html?video=x8abc12"],
    ["https://vimeo.com/123456789", "vimeo", "https://player.vimeo.com/video/123456789?dnt=1"],
    ["https://vimeo.com/123456789/abcdef1234", "vimeo", "https://player.vimeo.com/video/123456789?dnt=1&h=abcdef1234"],
    ["https://cdn.example.com/media/demo.mp4", "file", "https://cdn.example.com/media/demo.mp4"],
    ["/videos/demo.webm", "file", "/videos/demo.webm"]
  ])("resolves %s", (url, provider, embedUrl) => {
    const video = resolveVideoUrl(url);
    expect(video?.provider).toBe(provider);
    expect(video?.embedUrl).toBe(embedUrl);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "https://evil.example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ%22onload%3D",
    "https://www.youtube.com/watch?v=short",
    "http://cdn.example.com/video.mp4",
    "https://cdn.example.com/page.html",
    "//cdn.example.com/video.mp4",
    "https://vimeo.com/abc",
    "https://www.dailymotion.com/video/<script>"
  ])("rejects %s", (url) => {
    expect(resolveVideoUrl(url)).toBeNull();
  });

  it("restricts providers", () => {
    expect(resolveVideoUrl("https://vimeo.com/123456789", { providers: ["youtube"] })).toBeNull();
    expect(resolveVideoUrl("https://youtu.be/dQw4w9WgXcQ", { providers: ["youtube"] })?.provider).toBe("youtube");
  });

  it("builds and parses video sources without letting a title inject lines", () => {
    const source = buildVideoSource({ url: "https://youtu.be/dQw4w9WgXcQ", title: "Ligne 1\n```\nhack" });
    expect(source).toBe("https://youtu.be/dQw4w9WgXcQ\ntitle: Ligne 1 ``` hack");
    expect(parseVideoSource(source)).toEqual({ url: "https://youtu.be/dQw4w9WgXcQ", title: "Ligne 1 ``` hack" });
  });

  it("parses start times", () => {
    expect(parseStartTime("90")).toBe(90);
    expect(parseStartTime("1h2m3s")).toBe(3723);
    expect(parseStartTime("abc")).toBe(0);
  });
});

describe("v0.2.7 – video blocks", () => {
  it("renders a fenced video block as a placeholder with a safe fallback link and round-trips it", () => {
    const markdown = "```video\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\ntitle: Démo\n```";
    const html = markdownToHtml(markdown);
    expect(html).toContain('data-wysime-kind="video"');
    expect(html).toContain('href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"');
    expect(html).not.toContain("<iframe");
    expect(htmlToMarkdown(html)).toBe(markdown);
    expect(markdownToHtml(markdown, { videos: false })).toContain("<pre><code");
  });

  it("creates a sandboxed, privacy-enhanced player at hydration time only", () => {
    const root = document.createElement("div");
    root.innerHTML = markdownToHtml("```video\nhttps://youtu.be/dQw4w9WgXcQ?t=42\ntitle: <b>Démo</b>\n```");
    hydrateVideos(root);
    const iframe = root.querySelector("iframe");
    expect(iframe.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42");
    expect(iframe.getAttribute("sandbox")).toContain("allow-scripts");
    expect(iframe.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    expect(iframe.getAttribute("allow")).not.toContain("camera");
    expect(iframe.getAttribute("loading")).toBe("lazy");
    expect(root.querySelector(".wysime-video-caption").textContent).toBe("<b>Démo</b>");
    expect(root.querySelector(".wysime-video-caption b")).toBeNull();

    const first = iframe;
    hydrateVideos(root);
    expect(root.querySelector("iframe")).toBe(first);
  });

  it("uses a native player for video files and a text fallback for unsupported URLs", () => {
    const root = document.createElement("div");
    root.innerHTML = markdownToHtml("```video\nhttps://cdn.example.com/a.mp4\n```\n\n```video\njavascript:alert(1)\n```");
    hydrateVideos(root);
    expect(root.querySelector("video").getAttribute("src")).toBe("https://cdn.example.com/a.mp4");
    expect(root.querySelectorAll("iframe").length).toBe(0);
    expect(root.querySelector(".wysime-video-unsupported").textContent).toBe("javascript:alert(1)");
    expect(root.innerHTML).not.toContain('href="javascript');
  });

  it("never lets iframes through the sanitizer", () => {
    const html = sanitizeHtml('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe><div data-wysime-kind="video" data-wysime-source="x" contenteditable="true">v</div>');
    expect(html).not.toContain("<iframe");
    expect(html).toContain('data-wysime-kind="video"');
    expect(html).toContain('contenteditable="false"');
  });

  it("inserts, edits and serializes videos from the editor", async () => {
    document.body.innerHTML = '<textarea id="source">Texte</textarea>';
    const videoDialog = vi.fn()
      .mockResolvedValueOnce({ source: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" })
      .mockResolvedValueOnce({ source: "https://vimeo.com/123456789\ntitle: Vimeo" });
    const editor = new WYSIMEditor("#source", { videoDialog });
    const button = editor.toolbar.querySelector('[data-action="video"]');
    expect(button.querySelector("svg")).not.toBeNull();

    await editor.runAction("video");
    expect(editor.editor.querySelector("iframe")).not.toBeNull();
    expect(editor.getMarkdown()).toContain("```video\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n```");
    expect(editor.getHtml()).not.toContain("<iframe");
    expect(editor.getHtml()).toContain("wysime-video-fallback");

    const edit = editor.editor.querySelector('[data-wysime-kind="video"] [data-wysime-edit-visual]');
    expect(edit.getAttribute("aria-label")).toBe("Modifier la vidéo");
    edit.click();
    await vi.waitFor(() => expect(editor.getMarkdown()).toContain("```video\nhttps://vimeo.com/123456789\ntitle: Vimeo\n```"));
    expect(videoDialog.mock.calls[1][0]).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(editor.editor.querySelector("iframe").getAttribute("src")).toBe("https://player.vimeo.com/video/123456789?dnt=1");
    editor.destroy();
  });

  it("can disable videos", () => {
    document.body.innerHTML = '<textarea id="source">```video\nhttps://youtu.be/dQw4w9WgXcQ\n```</textarea>';
    const editor = new WYSIMEditor("#source", { videos: false });
    expect(editor.toolbar.querySelector('[data-action="video"]')).toBeNull();
    expect(editor.editor.querySelector("iframe")).toBeNull();
    expect(editor.getMarkdown()).toBe("```video\nhttps://youtu.be/dQw4w9WgXcQ\n```");
    editor.destroy();
  });

  it("validates URLs and normalizes them in the built-in dialog", async () => {
    document.body.innerHTML = "";
    const promise = openVideoDialog("", { locale: "fr" });
    await nextTick();
    const dialog = document.querySelector(".wysime-video-dialog");
    const input = dialog.querySelector("[data-video-url]");
    input.value = "https://example.com/video";
    input.dispatchEvent(new Event("input"));
    expect(dialog.querySelector("[data-video-detected]").classList.contains("is-valid")).toBe(false);
    dialog.querySelector("[data-confirm]").click();
    expect(document.querySelector(".wysime-video-dialog")).not.toBeNull();

    input.value = "https://youtu.be/dQw4w9WgXcQ?si=abc&t=30";
    input.dispatchEvent(new Event("input"));
    expect(dialog.querySelector("[data-video-detected]").textContent).toContain("YouTube");
    dialog.querySelector("[data-video-title]").value = "  Ma vidéo  ";
    dialog.querySelector("[data-confirm]").click();
    expect(await promise).toEqual({ source: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s\ntitle: Ma vidéo" });
  });
});
