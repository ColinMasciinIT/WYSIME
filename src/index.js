/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
import "./styles.css";

export { WYSIMEditor, DEFAULT_COLOR_PALETTE, DEFAULT_HIGHLIGHT_PALETTE, DEFAULT_TABLE_PALETTE } from "./editor.js";
export { markdownToHtml, renderInline, stripFrontMatter } from "./markdown.js";
export { htmlToMarkdown } from "./html-to-markdown.js";
export { hydrateVisuals, parseNaturalChart, splitChartSource, DEFAULT_VISUAL_RUNTIME } from "./visuals.js";
export { resolveVideoUrl, parseVideoSource, buildVideoSource, hydrateVideos, VIDEO_PROVIDERS } from "./video.js";
export {
  sanitizeHtml,
  escapeHtml,
  escapeAttribute,
  isAllowedLinkUrl,
  isAllowedImageUrl,
  normalizeColor,
  DEFAULT_SANITIZE_OPTIONS
} from "./sanitize.js";

export async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error || new Error("Unable to read file.")));
    reader.readAsDataURL(file);
  });
}
