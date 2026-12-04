import { describe, expect, it } from "vitest";
import { WYSIMEditor } from "../src/editor.js";
import { setBlockType } from "../src/dom.js";
import { markdownToHtml } from "../src/markdown.js";
import { normalizeColor } from "../src/sanitize.js";
import { hydrateVideos, resetVideoNodes, resolveVideoUrl } from "../src/video.js";

function render(markdown) {
  const root = document.createElement("div");
  root.innerHTML = markdownToHtml(markdown);
  return root;
}

describe("CodeQL security regressions", () => {
  it("keeps code text literal when converting PRE to an ordinary block", () => {
    const root = document.createElement("div");
    root.contentEditable = "true";
    document.body.appendChild(root);
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    const payload = '<img src=x onerror=alert(1)>';
    code.textContent = payload;
    pre.appendChild(code);
    root.appendChild(pre);
    const range = document.createRange();
    range.selectNodeContents(code);
    try {
      setBlockType(root, range, "H2");
      expect(root.querySelector("h2").textContent).toBe(payload);
      expect(root.querySelector("img")).toBeNull();
    } finally { root.remove(); }
  });

  it("keeps valid image layout attributes and leaves unknown metadata literal", () => {
    const root = render("![a](/a.png){width=60% align=center}");
    expect(root.querySelector("img").style.width).toBe("60%");
    const invalid = render("![a](/a.png){unknown=value}");
    expect(invalid.textContent).toContain("{unknown=value}");
  });

  it("handles long malformed image metadata without nested regex backtracking", () => {
    const root = render("![a](/a.png){width=" + "!align=".repeat(5000));
    expect(root.querySelector("img")).not.toBeNull();
    expect(root.textContent).toContain("{width=");
  });

  it("normalizes valid CSS colours and rejects malformed long inputs", () => {
    expect(normalizeColor("rgb(255, 0, 0)")).toBe("#ff0000");
    expect(normalizeColor("rgb(255   0   0 / 50%)")).toBe("#ff0000");
    expect(normalizeColor("rgb(1," + " ".repeat(50000) + "x)")).toBeNull();
  });

  it("renders unsupported video fallback and captions as text after hydration and reset", () => {
    const payload = '<img src=x onerror=alert(1)>';
    const root = render("```video\njavascript:alert(1)\ntitle: " + payload + "\n```");
    hydrateVideos(root);
    expect(root.querySelector(".wysime-video-unsupported").textContent).toBe(payload);
    expect(root.querySelector("img, iframe")).toBeNull();
    resetVideoNodes(root);
    expect(root.querySelector(".wysime-video-unsupported").textContent).toBe(payload);
    expect(root.querySelector("img, iframe")).toBeNull();
  });

  it("rejects backslash-based relative video URLs", () => {
    expect(resolveVideoUrl("/\\evil.example/video.mp4")).toBeNull();
    expect(resolveVideoUrl("/videos/demo.mp4")?.provider).toBe("file");
  });

  it.each([
    ["/videos/demo.mp4?token=a%2Fb&quality=hd", "/videos/demo.mp4?token=a%2Fb&quality=hd"],
    ["https://cdn.example.com/demo.mp4?token=a%252Fb&x=1", "https://cdn.example.com/demo.mp4?token=a%252Fb&x=1"],
    ["/videos/demo.mp4?label=<tag>", "/videos/demo.mp4?label=%3Ctag%3E"]
  ])("preserves safe video URLs at both DOM boundaries: %s", (url, expected) => {
    const root = document.createElement("div");
    const node = document.createElement("div");
    node.setAttribute("data-wysime-kind", "video");
    node.setAttribute("data-wysime-source", encodeURIComponent(url));
    root.appendChild(node);
    hydrateVideos(root);
    expect(root.querySelector("video").getAttribute("src")).toBe(expected);
    resetVideoNodes(root);
    expect(root.querySelector("a").getAttribute("href")).toBe(expected);
    expect(root.querySelector("tag")).toBeNull();
  });

  it("treats a caller-supplied placeholder as data and retains toolbar controls", () => {
    const mount = document.createElement("div");
    document.body.appendChild(mount);
    const payload = '\"/><img src=x onerror=alert(1)>';
    const editor = new WYSIMEditor(mount, { placeholder: payload });
    try {
      expect(editor.editor.getAttribute("data-placeholder")).toBe(payload);
      expect(editor.host.querySelector("img, [onerror]")).toBeNull();
      expect(editor.toolbar.querySelector("[data-block-style]")).not.toBeNull();
      expect(editor.toolbar.querySelector("[data-action=video] svg path")).not.toBeNull();
      expect(editor.toolbar.querySelector("[data-image-input]").type).toBe("file");
    } finally { editor.destroy(); mount.remove(); }
  });
});
