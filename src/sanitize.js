/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
import createDOMPurify from "dompurify";

const DOMPurify = typeof createDOMPurify?.sanitize === "function"
  ? createDOMPurify
  : createDOMPurify(globalThis.window ?? globalThis);

const DEFAULT_ALLOWED_TAGS = [
  "p", "br", "strong", "b", "em", "i", "u", "del", "s", "sub", "sup", "code", "pre", "mark",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "ul", "ol", "li", "input", "a", "img",
  "table", "thead", "tbody", "tr", "th", "td", "div", "section", "aside", "span", "small"
];

// `role`, `aria-multiline` and other editor-shell attributes are intentionally not allowed in content.
const DEFAULT_ALLOWED_ATTR = [
  "href", "title", "target", "rel", "src", "alt", "class", "style", "type", "checked", "disabled",
  "aria-label", "contenteditable", "data-callout", "data-title",
  "data-wysime-kind", "data-wysime-source", "data-wysime-display"
];

const VISUAL_KINDS = new Set(["math", "chart", "mermaid", "video"]);
const ALIGNABLE_BLOCKS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE"]);

export const IMAGE_ALIGNMENTS = Object.freeze(["left", "center", "right", "float-left", "float-right"]);

export const DEFAULT_SANITIZE_OPTIONS = Object.freeze({
  allowDataImages: true,
  allowBlobImages: true,
  allowRelativeLinks: true,
  allowRelativeImages: true,
  allowTextColors: true,
  allowTableColors: true
});

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

/**
 * Browsers ignore ASCII whitespace and control characters inside URL schemes
 * ("java\tscript:" is "javascript:"), so they are removed before any check.
 */
const URL_IGNORED_CHARACTERS = new RegExp(
  "[\\u0000-\\u0020\\u007f-\\u009f\\u00a0\\u1680\\u180e\\u2000-\\u2029\\u205f\\u3000\\ufeff]",
  "g"
);

function normalizeUrl(value) {
  return String(value || "").replace(URL_IGNORED_CHARACTERS, "");
}

export function isAllowedLinkUrl(value, options = {}) {
  const opts = { ...DEFAULT_SANITIZE_OPTIONS, ...options };
  const url = normalizeUrl(value);
  if (!url) return false;
  if (/^(https?:|mailto:)/i.test(url)) return true;
  if (opts.allowRelativeLinks && (/^(\/|#|\.\/|\.\.\/)/.test(url) || !/^[a-z][a-z0-9+.-]*:/i.test(url))) return true;
  return false;
}

export function isAllowedImageUrl(value, options = {}) {
  const opts = { ...DEFAULT_SANITIZE_OPTIONS, ...options };
  const url = normalizeUrl(value);
  if (!url) return false;
  if (/^https?:/i.test(url)) return true;
  if (opts.allowBlobImages && /^blob:/i.test(url)) return true;
  if (opts.allowDataImages && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(url)) return true;
  if (opts.allowRelativeImages && (/^(\/|\.\/|\.\.\/)/.test(url) || !/^[a-z][a-z0-9+.-]*:/i.test(url))) return true;
  return false;
}

function isExternalUrl(value) {
  return /^(https?:)?\/\//i.test(normalizeUrl(value));
}

/**
 * Returns a canonical lowercase `#rrggbb` colour, or null when the value is not a plain colour.
 * Accepts `#rgb`, `#rrggbb` and `rgb()/rgba()` (as produced by CSSOM serialization).
 */
const NAMED_COLORS = Object.freeze({
  black: "#000000", white: "#ffffff", gray: "#808080", grey: "#808080", silver: "#c0c0c0",
  red: "#ff0000", maroon: "#800000", orange: "#ffa500", yellow: "#ffff00", olive: "#808000",
  lime: "#00ff00", green: "#008000", teal: "#008080", aqua: "#00ffff", cyan: "#00ffff",
  blue: "#0000ff", navy: "#000080", purple: "#800080", fuchsia: "#ff00ff", magenta: "#ff00ff",
  pink: "#ffc0cb", brown: "#a52a2a"
});

export function normalizeColor(value) {
  const input = String(value ?? "").trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, input)) return NAMED_COLORS[input];
  let match = input.match(/^#([0-9a-f]{3})$/);
  if (match) return `#${match[1].split("").map((char) => char + char).join("")}`;
  match = input.match(/^#([0-9a-f]{6})$/);
  if (match) return `#${match[1]}`;
  match = input.replace(/\s+/g, " ").match(/^rgba?\( ?(\d{1,3}) ?[, ] ?(\d{1,3}) ?[, ] ?(\d{1,3}) ?(?:[,/] ?(?:0?\.\d+|[01]|\d{1,3}%) ?)?\)$/);
  if (match) {
    const channels = match.slice(1, 4).map(Number);
    if (channels.some((channel) => channel > 255)) return null;
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }
  return null;
}

function styleDeclarations(style) {
  const declarations = new Map();
  String(style || "").split(";").forEach((part) => {
    const index = part.indexOf(":");
    if (index < 0) return;
    const name = part.slice(0, index).trim().toLowerCase();
    const value = part.slice(index + 1).trim();
    if (name && value && !declarations.has(name)) declarations.set(name, value);
  });
  return declarations;
}

/** Validates an image width such as `60%` or `640px`. Returns the canonical value or "". */
export function normalizeImageWidth(value) {
  const match = String(value ?? "").trim().toLowerCase().match(/^(\d{1,4})(%|px)$/);
  if (!match) return "";
  const amount = Number(match[1]);
  if (match[2] === "%" && amount >= 1 && amount <= 100) return `${amount}%`;
  if (match[2] === "px" && amount >= 1 && amount <= 4000) return `${amount}px`;
  return "";
}

export function normalizeImageAlign(value) {
  const align = String(value ?? "").trim().toLowerCase();
  return IMAGE_ALIGNMENTS.includes(align) ? align : "";
}

/** Canonical inline style for an image layout. Used by the parser, the editor and the sanitizer. */
export function imageLayoutStyle({ width = "", align = "" } = {}) {
  const safe = [];
  const normalizedWidth = normalizeImageWidth(width);
  if (normalizedWidth) safe.push(`width:${normalizedWidth}`, "height:auto");
  const normalizedAlign = normalizeImageAlign(align);
  if (normalizedAlign === "center") safe.push("margin-left:auto", "margin-right:auto");
  if (normalizedAlign === "right") safe.push("margin-left:auto", "margin-right:0");
  if (normalizedAlign === "float-left") safe.push("float:left", "margin-right:1em");
  if (normalizedAlign === "float-right") safe.push("float:right", "margin-left:1em");
  return safe.join(";");
}

/** Reads `{ width, align }` back from an image element or a style string. */
export function readImageLayout(imageOrStyle) {
  const style = typeof imageOrStyle === "string"
    ? imageOrStyle
    : String(imageOrStyle?.getAttribute?.("style") || "");
  const declarations = styleDeclarations(style);
  const fallbackWidth = typeof imageOrStyle === "string" ? "" : imageOrStyle?.getAttribute?.("width") || "";
  const width = normalizeImageWidth(declarations.get("width") || "")
    || (/^\d{1,4}$/.test(fallbackWidth) ? normalizeImageWidth(`${fallbackWidth}px`) : "");
  const float = String(declarations.get("float") || "").toLowerCase();
  const marginLeft = String(declarations.get("margin-left") || "").toLowerCase();
  const marginRight = String(declarations.get("margin-right") || "").toLowerCase();
  let align = "";
  if (float === "left") align = "float-left";
  else if (float === "right") align = "float-right";
  else if (marginLeft === "auto" && marginRight === "auto") align = "center";
  else if (marginLeft === "auto") align = "right";
  return { width, align };
}

function sanitizeStyle(element, options) {
  const style = String(element.getAttribute("style") || "");
  if (!style) return;
  const declarations = styleDeclarations(style);
  const safe = [];
  const tag = element.tagName;

  if (tag === "IMG") {
    const layout = imageLayoutStyle(readImageLayout(style));
    if (layout) safe.push(layout);
  } else {
    const align = String(declarations.get("text-align") || "").toLowerCase();
    if (ALIGNABLE_BLOCKS.has(tag) && ["left", "center", "right", "justify"].includes(align)) safe.push(`text-align:${align}`);

    if (options.allowTextColors && tag === "SPAN") {
      const color = normalizeColor(declarations.get("color"));
      if (color) safe.push(`color:${color}`);
    }
    const background = normalizeColor(declarations.get("background-color") || declarations.get("background"));
    if (background) {
      if (options.allowTextColors && (tag === "MARK" || tag === "SPAN")) safe.push(`background-color:${background}`);
      if (options.allowTableColors && (tag === "TD" || tag === "TH")) safe.push(`background-color:${background}`);
    }
  }

  if (safe.length) element.setAttribute("style", safe.join(";"));
  else element.removeAttribute("style");
}

function applyPostPolicy(html, options = {}) {
  const opts = { ...DEFAULT_SANITIZE_OPTIONS, ...options };
  const template = document.createElement("template");
  template.innerHTML = html;

  template.content.querySelectorAll("a").forEach((link) => {
    const href = link.getAttribute("href") || "";
    if (!isAllowedLinkUrl(href, opts)) {
      link.removeAttribute("href");
      link.removeAttribute("target");
      link.removeAttribute("rel");
      return;
    }
    if (isExternalUrl(href)) {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
    } else {
      link.removeAttribute("target");
      link.removeAttribute("rel");
    }
  });

  template.content.querySelectorAll("img").forEach((image) => {
    if (!isAllowedImageUrl(image.getAttribute("src") || "", opts)) image.remove();
  });

  // Only task checkboxes are content; any other form control is dropped.
  template.content.querySelectorAll("input").forEach((input) => {
    if (String(input.getAttribute("type") || "").toLowerCase() !== "checkbox") {
      input.remove();
      return;
    }
    input.setAttribute("type", "checkbox");
    input.removeAttribute("name");
    input.removeAttribute("value");
  });

  // Non-editable islands are reserved for WYSIME visual placeholders.
  template.content.querySelectorAll("[contenteditable]").forEach((node) => {
    const visual = VISUAL_KINDS.has(node.getAttribute("data-wysime-kind") || "");
    if (visual) node.setAttribute("contenteditable", "false");
    else node.removeAttribute("contenteditable");
  });
  template.content.querySelectorAll("[data-wysime-kind]").forEach((node) => {
    if (!VISUAL_KINDS.has(node.getAttribute("data-wysime-kind") || "")) node.removeAttribute("data-wysime-kind");
  });

  template.content.querySelectorAll("[style]").forEach((node) => sanitizeStyle(node, opts));

  return template.innerHTML;
}

export function sanitizeHtml(html, options = {}) {
  const purified = DOMPurify.sanitize(String(html || ""), {
    ALLOWED_TAGS: DEFAULT_ALLOWED_TAGS,
    ALLOWED_ATTR: DEFAULT_ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    KEEP_CONTENT: true
  });
  return applyPostPolicy(purified, options);
}
