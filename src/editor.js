/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
import { icons } from "./icons.js";
import { markdownToHtml } from "./markdown.js";
import { htmlToMarkdown } from "./html-to-markdown.js";
import {
  sanitizeHtml,
  escapeHtml,
  escapeAttribute,
  isAllowedImageUrl,
  isAllowedLinkUrl,
  normalizeColor,
  normalizeImageWidth,
  imageLayoutStyle
} from "./sanitize.js";
import {
  captureRange,
  restoreRange,
  insertHtmlAtRange,
  toggleInline,
  removeFormatting,
  setBlockType,
  applyAlignment,
  insertList,
  insertTask,
  rangeInside,
  applyInlineColor,
  currentBlockType,
  isInlineActive
} from "./dom.js";
import { createVideoPlaceholder, resetVideoNodes, VIDEO_PROVIDERS } from "./video.js";
import {
  openCodeDialog,
  openTableDialog,
  openLinkDialog,
  openCalloutDialog,
  openStepsDialog,
  openImagePropertiesDialog,
  openEquationDialog,
  openVideoDialog,
  openVisualDialog,
  showErrorDialog
} from "./dialogs.js";
import { getMessages } from "./i18n.js";
import { createMathPlaceholder, createVisualPlaceholder, decodeVisualSource, encodeVisualSource, hydrateVisuals } from "./visuals.js";

export const DEFAULT_COLOR_PALETTE = Object.freeze([
  "#1c2430", "#667085", "#d92d20", "#dc6803", "#ca8a04", "#16a34a",
  "#0e9384", "#315efb", "#7a5af8", "#c11574", "#ffffff", "#000000"
]);

export const DEFAULT_HIGHLIGHT_PALETTE = Object.freeze([
  "#fef08a", "#fed7aa", "#fecaca", "#bbf7d0", "#a5f3fc", "#bfdbfe", "#ddd6fe", "#fbcfe8"
]);

export const DEFAULT_TABLE_PALETTE = Object.freeze([
  "#f2f4f7", "#e0f2fe", "#dbeafe", "#dcfce7", "#fef9c3", "#ffedd5", "#fee2e2", "#f3e8ff"
]);

const HEIGHT_MODES = new Set(["grow", "fixed", "resizable"]);
const CALLOUT_TYPES = new Set(["info", "attention", "succes", "critique", "danger"]);

const DEFAULT_OPTIONS = Object.freeze({
  images: true,
  equations: true,
  charts: true,
  diagrams: true,
  textColors: true,
  tableColors: true,
  videos: true,
  videoProviders: VIDEO_PROVIDERS,
  markdownMode: true,
  initialMode: "wysiwyg",
  heightMode: "grow",
  height: "420px",
  minHeight: "280px",
  maxHeight: null,
  stickyToolbar: true,
  stickyOffset: 0,
  colorPalette: DEFAULT_COLOR_PALETTE,
  highlightPalette: DEFAULT_HIGHLIGHT_PALETTE,
  tablePalette: DEFAULT_TABLE_PALETTE,
  visualRuntime: {},
  uploadImage: null,
  maxImageBytes: 8 * 1024 * 1024,
  acceptedImageTypes: ["image/png", "image/jpeg", "image/gif", "image/webp"],
  initialValue: "",
  placeholder: "Commencez à écrire…",
  readOnly: false,
  autofocus: false,
  internalLinks: [],
  locale: "fr",
  sanitizeOptions: {},
  onChange: null
});

function resolveElement(target) {
  if (typeof target === "string") return document.querySelector(target);
  return target instanceof Element ? target : null;
}

function cssLength(value, fallback = "") {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return `${Math.round(value)}px`;
  const text = String(value).trim().toLowerCase();
  return /^\d{1,5}(?:\.\d{1,3})?(?:px|rem|em|vh|dvh|svh|lvh|%)$/.test(text) ? text : fallback;
}

function paletteColors(values, fallback) {
  const colors = (Array.isArray(values) ? values : fallback).map(normalizeColor).filter(Boolean);
  return Array.from(new Set(colors.length ? colors : fallback)).slice(0, 32);
}

function swatchesHtml(colors, kind, messages) {
  return colors.map((color) => `<button type="button" class="wysime-swatch" data-color-kind="${kind}" data-color="${color}" style="--wysime-swatch:${color}" title="${escapeAttribute(messages.colors.swatch(color))}" aria-label="${escapeAttribute(messages.colors.swatch(color))}"></button>`).join("");
}

function colorMenuHtml(options, messages) {
  const c = messages.colors;
  const section = (kind, title, colors, icon, removeLabel) => `
    <div class="wysime-color-section" role="group" aria-label="${escapeAttribute(title)}">
      <div class="wysime-color-section-title">${icon}<span>${escapeHtml(title)}</span></div>
      <div class="wysime-swatches">${swatchesHtml(colors, kind, messages)}</div>
      <div class="wysime-color-actions">
        <button type="button" class="wysime-color-none" data-color-kind="${kind}" data-color="" title="${escapeAttribute(removeLabel)}">${escapeHtml(c.remove)}</button>
        <label class="wysime-color-custom" title="${escapeAttribute(c.custom)}">${escapeHtml(c.custom)}<input type="color" data-color-custom="${kind}" value="${colors[0]}" aria-label="${escapeAttribute(`${title} – ${c.custom}`)}"></label>
      </div>
    </div>`;
  return `
      <details class="wysime-toolbar-menu wysime-color-menu" data-color-menu>
        <summary title="${escapeAttribute(messages.toolbar.textColors)}" aria-label="${escapeAttribute(messages.toolbar.textColors)}">${icons.textColor}</summary>
        <div class="wysime-toolbar-menu-content wysime-color-menu-content">
          ${section("color", c.text, options.colorPalette, icons.textColor, c.removeText)}
          ${section("highlight", c.highlight, options.highlightPalette, icons.highlight, c.removeHighlight)}
        </div>
      </details>`;
}

function toolbarHtml(options = {}) {
  const {
    images = true,
    equations = true,
    charts = true,
    diagrams = true,
    textColors = true,
    videos = true,
    markdownMode = true,
    messages = getMessages("fr")
  } = options;
  const t = messages.toolbar;
  return `
    <div class="wysime-toolbar" role="toolbar" aria-label="${escapeAttribute(t.aria)}">
      <select class="wysime-toolbar-select" data-block-style title="${escapeAttribute(t.textStyle)}" aria-label="${escapeAttribute(t.textStyle)}">
        <option value="P">${escapeHtml(t.normal)}</option>
        <option value="H1">${escapeHtml(t.heading1)}</option>
        <option value="H2">${escapeHtml(t.heading2)}</option>
        <option value="H3">${escapeHtml(t.heading3)}</option>
        <option value="H4">${escapeHtml(t.heading4)}</option>
        <option value="H5">${escapeHtml(t.heading5)}</option>
        <option value="H6">${escapeHtml(t.heading6)}</option>
        <option value="BLOCKQUOTE">${escapeHtml(t.quote)}</option>
        <option value="PRE">${escapeHtml(t.codeStyle)}</option>
      </select>

      <button type="button" data-inline="strong" title="${escapeAttribute(t.bold)}" aria-label="${escapeAttribute(t.bold)}" aria-pressed="false"><strong>B</strong></button>
      <button type="button" data-inline="u" title="${escapeAttribute(t.underline)}" aria-label="${escapeAttribute(t.underline)}" aria-pressed="false"><u>U</u></button>
      <button type="button" data-inline="em" title="${escapeAttribute(t.italic)}" aria-label="${escapeAttribute(t.italic)}" aria-pressed="false"><em>I</em></button>
      ${textColors ? colorMenuHtml(options, messages) : ""}

      <details class="wysime-toolbar-menu">
        <summary title="${escapeAttribute(t.moreFormatting)}" aria-label="${escapeAttribute(t.moreFormatting)}">${icons.chevron}</summary>
        <div class="wysime-toolbar-menu-content">
          <button type="button" data-inline="del">${escapeHtml(t.strike)}</button>
          <button type="button" data-inline="sub">${escapeHtml(t.subscript)}</button>
          <button type="button" data-inline="sup">${escapeHtml(t.superscript)}</button>
          <button type="button" data-inline="code">${escapeHtml(t.inlineCode)}</button>
          <button type="button" data-remove-format>${escapeHtml(t.clearFormatting)}</button>
        </div>
      </details>

      <button type="button" data-list="ul" title="${escapeAttribute(t.bulletList)}" aria-label="${escapeAttribute(t.bulletList)}">•</button>
      <button type="button" data-list="ol" title="${escapeAttribute(t.orderedList)}" aria-label="${escapeAttribute(t.orderedList)}">1.</button>
      <button type="button" data-action="task" title="${escapeAttribute(t.task)}" aria-label="${escapeAttribute(t.task)}">□</button>

      <details class="wysime-toolbar-menu">
        <summary title="${escapeAttribute(t.alignment)}" aria-label="${escapeAttribute(t.alignment)}">${icons.align}</summary>
        <div class="wysime-toolbar-menu-content">
          <button type="button" data-align="left">${escapeHtml(t.alignLeft)}</button>
          <button type="button" data-align="center">${escapeHtml(t.alignCenter)}</button>
          <button type="button" data-align="right">${escapeHtml(t.alignRight)}</button>
          <button type="button" data-align="justify">${escapeHtml(t.alignJustify)}</button>
        </div>
      </details>

      <button type="button" data-action="code-block" title="${escapeAttribute(t.codeBlock)}" aria-label="${escapeAttribute(t.codeBlock)}">${icons.code}</button>
      ${equations ? `<button type="button" data-action="equation" title="${escapeAttribute(t.equation)}" aria-label="${escapeAttribute(t.equation)}">${icons.equation}</button>` : ""}
      ${(charts || diagrams) ? `<button type="button" data-action="visual" title="${escapeAttribute(t.visual)}" aria-label="${escapeAttribute(t.visual)}">${icons.visual}</button>` : ""}
      ${videos ? `<button type="button" data-action="video" title="${escapeAttribute(t.video)}" aria-label="${escapeAttribute(t.video)}">${icons.video}</button>` : ""}
      ${images ? `<label class="wysime-upload-button" title="${escapeAttribute(t.image)}" aria-label="${escapeAttribute(t.image)}">${icons.image}<input data-image-input type="file" accept="image/png,image/jpeg,image/gif,image/webp"></label>` : ""}
      <button type="button" data-action="table" title="${escapeAttribute(t.table)}" aria-label="${escapeAttribute(t.table)}">${icons.table}</button>
      <button type="button" data-action="link" title="${escapeAttribute(t.link)}" aria-label="${escapeAttribute(t.link)}">${icons.link}</button>
      <button type="button" data-action="callout" title="${escapeAttribute(t.callout)}" aria-label="${escapeAttribute(t.callout)}">${icons.callout}</button>
      <button type="button" data-action="steps" title="${escapeAttribute(t.steps)}" aria-label="${escapeAttribute(t.steps)}">${icons.steps}</button>
      ${markdownMode ? `
      <div class="wysime-mode-switch" role="group" aria-label="${escapeAttribute(t.editorMode)}" data-mode-switch>
        <button type="button" data-mode="wysiwyg" title="${escapeAttribute(t.modeWysiwyg)}" aria-label="${escapeAttribute(t.modeWysiwyg)}" aria-pressed="true">${icons.wysiwyg}</button>
        <button type="button" data-mode="markdown" title="${escapeAttribute(t.modeMarkdown)}" aria-label="${escapeAttribute(t.modeMarkdown)}" aria-pressed="false">${icons.markdown}</button>
      </div>` : ""}

      <button type="button" class="wysime-toolbar-mobile-toggle" data-mobile-toggle title="${escapeAttribute(t.moreTools)}" aria-label="${escapeAttribute(t.moreTools)}" aria-expanded="false">${icons.chevron}</button>
    </div>`;
}

function tableHtml(config, messages = getMessages("fr")) {
  const rows = Array.from({ length: config.rows }, (_, rowIndex) => {
    const cells = Array.from({ length: config.cols }, (_, colIndex) => {
      const header = (config.headerRow && rowIndex === 0) || (config.headerColumn && colIndex === 0);
      const tag = header ? "th" : "td";
      const text = config.headerRow && rowIndex === 0
        ? messages.table.column(colIndex + 1)
        : config.headerColumn && colIndex === 0
          ? messages.table.row(rowIndex + 1)
          : messages.table.cell;
      return `<${tag}>${escapeHtml(text)}</${tag}>`;
    }).join("");
    return `<tr>${cells}</tr>`;
  });
  const head = config.headerRow ? `<thead>${rows.shift()}</thead>` : "";
  return `<table>${head}<tbody>${rows.join("")}</tbody></table>`;
}

function calloutHtml({ type, title, content }, messages = getMessages("fr")) {
  const labels = {
    info: messages.callout.info,
    attention: messages.callout.attention,
    succes: messages.callout.success,
    critique: messages.callout.critical,
    danger: messages.callout.danger
  };
  const normalized = CALLOUT_TYPES.has(type) ? type : "info";
  const renderedTitle = title || labels[normalized] || labels.info;
  const body = markdownToHtml(content || messages.callout.defaultContent, { sanitize: true });
  const cssType = normalized === "succes" ? "success" : normalized === "critique" ? "critical" : normalized;
  return `<aside class="wysime-callout wysime-callout-${cssType}" data-callout="${escapeAttribute(normalized)}" data-title="${escapeAttribute(renderedTitle)}"><div class="wysime-callout-title">${escapeHtml(renderedTitle)}</div><div class="wysime-callout-content">${body}</div></aside>`;
}

function stepsHtml(steps) {
  return `<ol class="wysime-steps">${steps.map((step) => `<li><div class="wysime-step-content"><p>${escapeHtml(step)}</p></div></li>`).join("")}</ol>`;
}

export class WYSIMEditor {
  constructor(target, options = {}) {
    this.target = resolveElement(target);
    if (!this.target) throw new Error("WYSIMEditor: target element not found.");

    this.options = {
      ...DEFAULT_OPTIONS,
      ...options,
      acceptedImageTypes: options.acceptedImageTypes || DEFAULT_OPTIONS.acceptedImageTypes,
      sanitizeOptions: { ...DEFAULT_OPTIONS.sanitizeOptions, ...(options.sanitizeOptions || {}) }
    };
    this.options.colorPalette = paletteColors(this.options.colorPalette, DEFAULT_COLOR_PALETTE);
    this.options.highlightPalette = paletteColors(this.options.highlightPalette, DEFAULT_HIGHLIGHT_PALETTE);
    this.options.tablePalette = paletteColors(this.options.tablePalette, DEFAULT_TABLE_PALETTE);
    this.messages = getMessages(this.options.locale);
    if (!Object.prototype.hasOwnProperty.call(options, "placeholder")) {
      this.options.placeholder = this.messages.placeholder;
    }
    this.savedRange = null;
    this.tablePopover = null;
    this.activeTable = null;
    this.activeTableCell = null;
    this.imagePopover = null;
    this.activeImage = null;
    this.syncing = false;
    this.destroyed = false;
    this.mode = "wysiwyg";
    this.internalDrag = false;
    this.abortController = new AbortController();

    this.source = this.target.tagName === "TEXTAREA" ? this.target : null;
    this.mount = this.source ? document.createElement("div") : this.target;
    if (this.source) {
      this.mount.className = "wysime-mount";
      this.source.insertAdjacentElement("afterend", this.mount);
      this.source.classList.add("wysime-source-hidden");
    }

    this.host = document.createElement("div");
    this.host.className = "wysime-shell";
    this.host.innerHTML = `${toolbarHtml({ ...this.options, messages: this.messages })}<div class="wysime-content" data-wysime-content><div class="wysime-editor" contenteditable="${this.options.readOnly ? "false" : "true"}" role="textbox" aria-multiline="true" data-placeholder="${escapeAttribute(this.options.placeholder)}"></div><textarea class="wysime-markdown-source wysime-hidden" data-markdown-source spellcheck="false" aria-label="${escapeAttribute(this.messages.markdownSource.aria)}" placeholder="${escapeAttribute(this.messages.markdownSource.placeholder)}"></textarea></div>`;
    this.mount.appendChild(this.host);
    this.toolbar = this.host.querySelector(".wysime-toolbar");
    this.content = this.host.querySelector(".wysime-content");
    this.editor = this.host.querySelector(".wysime-editor");
    this.markdownSource = this.host.querySelector("[data-markdown-source]");

    if (this.options.readOnly) this.host.classList.add("wysime-readonly");
    this.applyLayout();

    this.bindEvents();
    const initial = this.source ? this.source.value : this.options.initialValue;
    this.setMarkdown(initial || "", { emit: false });
    if (this.options.initialMode === "markdown" && !this.options.readOnly) this.setMode("markdown", { focus: false });
    if (this.options.autofocus && !this.options.readOnly) this.focus();
  }

  /** Effective sanitizer policy for content entering the editor from outside (paste, drop). */
  get incomingSanitizeOptions() {
    const base = this.options.sanitizeOptions;
    return {
      ...base,
      allowTextColors: this.options.textColors !== false && base.allowTextColors !== false,
      allowTableColors: this.options.tableColors !== false && base.allowTableColors !== false
    };
  }

  applyLayout() {
    const mode = HEIGHT_MODES.has(this.options.heightMode) ? this.options.heightMode : "grow";
    this.options.heightMode = mode;
    HEIGHT_MODES.forEach((item) => this.host.classList.toggle(`wysime-height-${item}`, item === mode));
    const maxHeight = cssLength(this.options.maxHeight, "");
    this.host.classList.toggle("wysime-has-max-height", mode === "grow" && Boolean(maxHeight));
    this.host.classList.toggle("wysime-sticky-toolbar", this.options.stickyToolbar !== false);
    this.host.style.setProperty("--wysime-height", cssLength(this.options.height, "420px"));
    this.host.style.setProperty("--wysime-min-height", cssLength(this.options.minHeight, "280px"));
    if (maxHeight) this.host.style.setProperty("--wysime-max-height", maxHeight);
    else this.host.style.removeProperty("--wysime-max-height");
    this.host.style.setProperty("--wysime-sticky-offset", cssLength(this.options.stickyOffset, "0px"));
    this.autoSizeMarkdownSource();
    return this;
  }

  /**
   * Changes how the editing area behaves vertically.
   * - "grow": the area grows with its content (optionally up to `maxHeight`, then scrolls).
   * - "fixed": the area keeps `height` and scrolls internally.
   * - "resizable": like "fixed", but the user can drag the bottom edge.
   */
  setHeightMode(heightMode, { height, minHeight, maxHeight, stickyToolbar, stickyOffset } = {}) {
    this.options.heightMode = heightMode;
    if (height !== undefined) this.options.height = height;
    if (minHeight !== undefined) this.options.minHeight = minHeight;
    if (maxHeight !== undefined) this.options.maxHeight = maxHeight;
    if (stickyToolbar !== undefined) this.options.stickyToolbar = stickyToolbar;
    if (stickyOffset !== undefined) this.options.stickyOffset = stickyOffset;
    if (heightMode !== "resizable") this.content.style.removeProperty("height");
    return this.applyLayout();
  }

  bindEvents() {
    const signal = this.abortController.signal;
    const save = () => this.saveSelection();
    ["keyup", "mouseup", "focus", "input"].forEach((eventName) => {
      this.editor.addEventListener(eventName, save, { signal });
    });

    document.addEventListener("selectionchange", () => {
      const range = captureRange(this.editor);
      if (range) {
        this.savedRange = range;
        this.updateToolbarState(range);
      }
    }, { signal });

    this.editor.addEventListener("input", () => this.sync(), { signal });
    this.editor.addEventListener("change", () => this.sync(), { signal });

    this.editor.addEventListener("keydown", (event) => this.handleKeydown(event), { signal });
    this.editor.addEventListener("paste", (event) => this.handlePaste(event), { signal });
    this.editor.addEventListener("drop", (event) => this.handleDrop(event), { signal });
    this.editor.addEventListener("dragstart", () => { this.internalDrag = true; }, { signal });
    this.editor.addEventListener("dragend", () => { this.internalDrag = false; }, { signal });
    this.editor.addEventListener("dragover", (event) => {
      if (Array.from(event.dataTransfer?.items || []).some((item) => item.kind === "file")) event.preventDefault();
    }, { signal });

    this.editor.addEventListener("dblclick", async (event) => {
      const image = event.target.closest("img");
      if (!image || !this.editor.contains(image) || this.options.readOnly) return;
      event.preventDefault();
      await this.editImage(image);
    }, { signal });

    this.editor.addEventListener("click", async (event) => {
      if (this.options.readOnly) return;
      const mathEdit = event.target.closest("[data-wysime-edit-math]");
      if (mathEdit) {
        event.preventDefault();
        event.stopPropagation();
        const mathNode = mathEdit.closest('[data-wysime-kind="math"]');
        if (mathNode && this.editor.contains(mathNode)) await this.editMathNode(mathNode);
        return;
      }
      const visualEdit = event.target.closest("[data-wysime-edit-visual]");
      if (visualEdit) {
        event.preventDefault();
        event.stopPropagation();
        const visualNode = visualEdit.closest('[data-wysime-kind="chart"],[data-wysime-kind="mermaid"],[data-wysime-kind="video"]');
        if (visualNode && this.editor.contains(visualNode)) await this.editVisualNode(visualNode);
        return;
      }
      const image = event.target.closest("img");
      if (image && this.editor.contains(image)) {
        event.preventDefault();
        this.closeTableControls();
        this.openImageControls(image);
        return;
      }
      this.closeImageControls();
      const table = event.target.closest("table");
      if (table && this.editor.contains(table)) {
        const cell = event.target.closest("th,td");
        this.openTableControls(table, cell);
      } else {
        this.closeTableControls();
      }
    }, { signal });

    this.toolbar?.addEventListener("mousedown", (event) => {
      const range = captureRange(this.editor);
      if (range) this.savedRange = range;
      if (event.target.closest("button,summary,label.wysime-upload-button")) event.preventDefault();
    }, { signal });

    document.addEventListener("mousedown", (event) => {
      if (this.tablePopover && this.activeTable
        && !this.tablePopover.contains(event.target) && !this.activeTable.contains(event.target)) {
        this.closeTableControls();
      }
      if (this.imagePopover && this.activeImage
        && !this.imagePopover.contains(event.target) && event.target !== this.activeImage) {
        this.closeImageControls();
      }
      this.toolbar?.querySelectorAll("details[open]").forEach((menu) => {
        if (!menu.contains(event.target)) menu.removeAttribute("open");
      });
    }, { signal });

    window.addEventListener("resize", () => this.positionPopovers(), { signal });
    window.addEventListener("scroll", () => this.positionPopovers(), { signal, capture: true });

    this.toolbar?.addEventListener("click", (event) => this.handleToolbarClick(event), { signal });
    this.toolbar?.querySelector("[data-block-style]")?.addEventListener("change", (event) => {
      const actionRange = this.cloneSavedRange();
      this.restoreSelection(actionRange);
      this.savedRange = setBlockType(this.editor, actionRange, event.target.value || "P");
      this.sync();
    }, { signal });

    this.toolbar?.querySelectorAll("[data-color-custom]").forEach((input) => {
      input.addEventListener("change", (event) => {
        this.applyColor(event.target.dataset.colorCustom, event.target.value);
        event.target.closest("details")?.removeAttribute("open");
      }, { signal });
    });

    this.toolbar?.querySelectorAll("details").forEach((menu) => {
      menu.addEventListener("toggle", () => {
        if (!menu.open) return;
        this.toolbar.querySelectorAll("details[open]").forEach((other) => {
          if (other !== menu) other.removeAttribute("open");
        });
      }, { signal });
    });

    this.toolbar?.querySelector("[data-image-input]")?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        await this.uploadAndInsertImage(file);
      } finally {
        event.target.value = "";
      }
    }, { signal });

    this.markdownSource.addEventListener("input", () => {
      if (this.mode !== "markdown") return;
      this.autoSizeMarkdownSource();
      this.emitChange(this.markdownSource.value);
    }, { signal });

    if (this.source) {
      this.source.addEventListener("input", () => {
        if (!this.syncing) this.refresh();
      }, { signal });
    }
  }

  handleKeydown(event) {
    if (this.options.readOnly) return;
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && !event.shiftKey) {
      const shortcuts = { b: "strong", i: "em", u: "u" };
      const tag = shortcuts[event.key.toLowerCase()];
      if (tag) {
        event.preventDefault();
        this.applyInline(tag);
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey) {
      const selection = window.getSelection();
      const rawNode = selection?.anchorNode;
      const node = rawNode?.nodeType === Node.ELEMENT_NODE ? rawNode : rawNode?.parentElement;
      const task = node?.closest?.(".wysime-task");
      if (task && this.editor.contains(task)) {
        event.preventDefault();
        const list = task.closest("ul,ol") || task;
        const paragraph = document.createElement("p");
        paragraph.appendChild(document.createElement("br"));
        list.insertAdjacentElement("afterend", paragraph);
        const range = rangeInside(paragraph);
        restoreRange(this.editor, range);
        this.savedRange = range.cloneRange();
        this.sync();
      }
    }
  }

  handlePaste(event) {
    if (this.options.readOnly) return;
    event.preventDefault();
    this.saveSelection();
    const html = event.clipboardData?.getData("text/html");
    const text = event.clipboardData?.getData("text/plain") || "";
    const content = html
      ? sanitizeHtml(html, this.incomingSanitizeOptions)
      : escapeHtml(text).replace(/\r?\n/g, "<br>");
    this.insertHtml(content);
  }

  async handleDrop(event) {
    if (this.options.readOnly) {
      event.preventDefault();
      return;
    }
    const file = Array.from(event.dataTransfer?.files || []).find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      if (!this.options.images) return;
      const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      if (range && this.editor.contains(range.commonAncestorContainer)) this.savedRange = range.cloneRange();
      await this.uploadAndInsertImage(file);
      return;
    }
    // Moving content inside the editor keeps the native behaviour; it is re-sanitized on sync.
    if (this.internalDrag) return;
    // External HTML is never inserted by the browser: it is sanitized like a paste.
    event.preventDefault();
    if ((event.dataTransfer?.files || []).length) return;
    const html = event.dataTransfer?.getData("text/html");
    const text = event.dataTransfer?.getData("text/plain") || "";
    if (!html && !text) return;
    const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
    if (range && this.editor.contains(range.commonAncestorContainer)) this.savedRange = range.cloneRange();
    this.insertHtml(html ? sanitizeHtml(html, this.incomingSanitizeOptions) : escapeHtml(text).replace(/\r?\n/g, "<br>"));
  }

  async handleToolbarClick(event) {
    if (this.options.readOnly) return;
    const actionRange = this.cloneSavedRange();
    const mobile = event.target.closest("[data-mobile-toggle]");
    if (mobile) {
      const expanded = this.toolbar.classList.toggle("wysime-toolbar-expanded");
      mobile.setAttribute("aria-expanded", String(expanded));
      return;
    }

    const modeButton = event.target.closest("[data-mode]");
    if (modeButton) {
      this.setMode(modeButton.dataset.mode);
      return;
    }

    if (this.mode === "markdown") return;

    const swatch = event.target.closest("[data-color-kind]");
    if (swatch) {
      this.applyColor(swatch.dataset.colorKind, swatch.dataset.color || null, actionRange);
      swatch.closest("details")?.removeAttribute("open");
      return;
    }

    const inline = event.target.closest("[data-inline]");
    if (inline) {
      this.applyInline(inline.dataset.inline, actionRange);
      inline.closest("details")?.removeAttribute("open");
      return;
    }

    if (event.target.closest("[data-remove-format]")) {
      this.restoreSelection(actionRange);
      this.savedRange = removeFormatting(this.editor, actionRange);
      event.target.closest("details")?.removeAttribute("open");
      this.sync();
      return;
    }

    const list = event.target.closest("[data-list]");
    if (list) {
      this.restoreSelection(actionRange);
      this.savedRange = insertList(this.editor, actionRange, list.dataset.list === "ol", this.messages.placeholders.listItem);
      this.sync();
      return;
    }

    const align = event.target.closest("[data-align]");
    if (align) {
      this.restoreSelection(actionRange);
      this.savedRange = applyAlignment(this.editor, actionRange, align.dataset.align);
      align.closest("details")?.removeAttribute("open");
      this.sync();
      return;
    }

    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    await this.runAction(action, actionRange);
  }

  applyInline(tag, range = this.cloneSavedRange()) {
    const actionRange = range?.cloneRange?.() || range;
    this.restoreSelection(actionRange);
    const placeholder = tag === "code" ? this.messages.placeholders.code : this.messages.placeholders.text;
    this.savedRange = toggleInline(this.editor, actionRange, tag, placeholder);
    this.saveSelection();
    this.updateToolbarState();
    this.sync();
  }

  /**
   * Applies a text colour (`kind = "color"`) or a highlight (`kind = "highlight"`) to the selection.
   * Pass `null` to remove it. Only plain `#rrggbb`-compatible colours are accepted.
   */
  applyColor(kind, color, range = this.cloneSavedRange()) {
    if (this.options.readOnly || this.options.textColors === false || this.mode === "markdown") return this;
    const safeKind = kind === "highlight" ? "highlight" : "color";
    const safeColor = color ? normalizeColor(color) : null;
    if (color && !safeColor) return this;
    const actionRange = range?.cloneRange?.() || range;
    if (!actionRange) return this;
    this.restoreSelection(actionRange);
    this.savedRange = applyInlineColor(this.editor, actionRange, safeKind, safeColor, this.messages.placeholders.text);
    if (safeColor) {
      this.host.style.setProperty(safeKind === "highlight" ? "--wysime-current-highlight" : "--wysime-current-text-color", safeColor);
    }
    this.sync();
    return this;
  }

  updateToolbarState(range = this.savedRange) {
    if (!this.toolbar || !range || this.mode === "markdown") return;
    const select = this.toolbar.querySelector("[data-block-style]");
    const blockType = currentBlockType(this.editor, range);
    if (select && blockType && select.value !== blockType) select.value = blockType;
    this.toolbar.querySelectorAll("button[data-inline][aria-pressed]").forEach((button) => {
      button.setAttribute("aria-pressed", String(isInlineActive(this.editor, range, button.dataset.inline)));
    });
  }

  getMode() {
    return this.mode;
  }

  /** Switches between the visual editor ("wysiwyg") and the raw Markdown source ("markdown"). */
  setMode(mode, { focus = true } = {}) {
    const next = mode === "markdown" ? "markdown" : "wysiwyg";
    if (next === this.mode || this.destroyed) return this;
    if (next === "markdown" && this.options.readOnly) return this;

    if (next === "markdown") {
      const markdown = this.sync({ emit: false });
      this.closeTableControls();
      this.closeImageControls();
      this.markdownSource.value = markdown;
      this.mode = "markdown";
    } else {
      this.mode = "wysiwyg";
    }

    const markdownMode = this.mode === "markdown";
    this.host.classList.toggle("wysime-mode-markdown", markdownMode);
    this.editor.classList.toggle("wysime-hidden", markdownMode);
    this.markdownSource.classList.toggle("wysime-hidden", !markdownMode);

    if (!markdownMode) {
      // The editor is visible again before visuals are rendered, so size-aware renderers
      // (Vega "container" width, Mermaid) measure the real layout.
      this.renderMarkdown(this.markdownSource.value);
      this.sync({ emit: true });
    }
    this.toolbar?.querySelectorAll("[data-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === this.mode));
    });
    this.toolbar?.querySelectorAll("button:not([data-mode]):not([data-mobile-toggle]),select,summary,input").forEach((control) => {
      if (markdownMode) control.setAttribute("aria-disabled", "true");
      else control.removeAttribute("aria-disabled");
      if (control.tagName === "SELECT" || control.tagName === "INPUT") control.disabled = markdownMode;
    });
    this.toolbar?.querySelectorAll("details[open]").forEach((menu) => menu.removeAttribute("open"));
    this.autoSizeMarkdownSource();

    if (focus) {
      if (markdownMode) {
        this.markdownSource.focus();
        this.markdownSource.setSelectionRange(0, 0);
      } else {
        this.editor.focus();
      }
    }
    this.host.dispatchEvent(new CustomEvent("wysime:modechange", { bubbles: true, detail: { mode: this.mode, editor: this } }));
    return this;
  }

  toggleMode() {
    return this.setMode(this.mode === "markdown" ? "wysiwyg" : "markdown");
  }

  autoSizeMarkdownSource() {
    if (!this.markdownSource) return;
    if (this.options.heightMode !== "grow" || this.mode !== "markdown") {
      this.markdownSource.style.removeProperty("height");
      return;
    }
    this.markdownSource.style.height = "auto";
    this.markdownSource.style.height = `${this.markdownSource.scrollHeight + 2}px`;
  }

  async runAction(action, range = this.cloneSavedRange()) {
    const actionRange = range?.cloneRange?.() || range;
    const selection = actionRange?.toString() || "";

    if (action === "markdown-mode" || action === "markdown-preview") {
      this.toggleMode();
      return;
    }

    if (action === "equation" && this.options.equations) {
      const result = await (this.options.equationDialog || openEquationDialog)(selection, { locale: this.options.locale, visualRuntime: this.options.visualRuntime });
      if (result?.latex) {
        const html = createMathPlaceholder(result.latex, result.display !== false);
        this.insertHtml(html, actionRange);
        await this.hydrateVisuals();
      }
      return;
    }

    if (action === "visual" && (this.options.charts || this.options.diagrams)) {
      const result = await (this.options.visualDialog || openVisualDialog)({ locale: this.options.locale, visualRuntime: this.options.visualRuntime });
      if (result?.kind === "chart" && this.options.charts && result.source) {
        this.insertHtml(createVisualPlaceholder("chart", result.source), actionRange);
        await this.hydrateVisuals();
      } else if (result?.kind === "mermaid" && this.options.diagrams && result.source) {
        this.insertHtml(createVisualPlaceholder("mermaid", result.source), actionRange);
        await this.hydrateVisuals();
      }
      return;
    }

    if (action === "video" && this.options.videos) {
      const result = await (this.options.videoDialog || openVideoDialog)("", {
        locale: this.options.locale,
        providers: this.options.videoProviders
      });
      if (result?.source) {
        this.insertHtml(createVideoPlaceholder(result.source, { videoProviders: this.options.videoProviders }), actionRange);
        await this.hydrateVisuals();
      }
      return;
    }

    if (action === "task") {
      this.savedRange = insertTask(this.editor, actionRange, selection || this.messages.placeholders.task);
      this.sync();
      return;
    }

    if (action === "link") {
      const resolver = this.options.linkDialog || openLinkDialog;
      const link = await resolver(selection, { internalLinks: this.options.internalLinks, locale: this.options.locale });
      if (!link?.href || !isAllowedLinkUrl(link.href, this.options.sanitizeOptions)) return;
      const title = link.title ? ` title="${escapeAttribute(link.title)}"` : "";
      this.insertHtml(`<a href="${escapeAttribute(link.href)}"${title}>${escapeHtml(link.label || link.href)}</a>`, actionRange);
      return;
    }

    if (action === "table") {
      const config = await (this.options.tableDialog || openTableDialog)({ locale: this.options.locale });
      if (config) this.insertHtml(tableHtml(config, this.messages), actionRange);
      return;
    }

    if (action === "code-block") {
      const result = await (this.options.codeDialog || openCodeDialog)(selection, { locale: this.options.locale });
      if (!result) return;
      const language = /^[A-Za-z0-9_-]+$/.test(result.language || "") ? result.language : "";
      this.insertHtml(`<pre><code${language ? ` class="language-${language}"` : ""}>${escapeHtml(result.code || "")}</code></pre>`, actionRange);
      return;
    }

    if (action === "callout") {
      const result = await (this.options.calloutDialog || openCalloutDialog)(selection, { locale: this.options.locale });
      if (result) this.insertHtml(calloutHtml(result, this.messages), actionRange);
      return;
    }

    if (action === "steps") {
      const result = await (this.options.stepsDialog || openStepsDialog)(selection, { locale: this.options.locale });
      if (result?.length) this.insertHtml(stepsHtml(result), actionRange);
    }
  }

  async editMathNode(mathNode) {
    if (!mathNode || this.options.readOnly || !this.options.equations) return;
    const source = decodeVisualSource(mathNode.dataset.wysimeSource || "");
    const display = mathNode.dataset.wysimeDisplay === "block";
    const result = await (this.options.equationDialog || openEquationDialog)(source, {
      locale: this.options.locale,
      visualRuntime: this.options.visualRuntime,
      display,
      mode: "edit"
    });
    if (!result?.latex) return;
    mathNode.dataset.wysimeSource = encodeVisualSource(result.latex);
    mathNode.dataset.wysimeDisplay = result.display === false ? "inline" : "block";
    mathNode.classList.toggle("wysime-math-block", result.display !== false);
    await this.hydrateVisuals();
    this.sync();
  }

  /** Reopens the chart/diagram dialog pre-filled with the source of an existing visual. */
  async editVisualNode(visualNode) {
    if (!visualNode || this.options.readOnly) return;
    if (visualNode.dataset.wysimeKind === "video") {
      if (!this.options.videos) return;
      const result = await (this.options.videoDialog || openVideoDialog)(decodeVisualSource(visualNode.dataset.wysimeSource || ""), {
        locale: this.options.locale,
        providers: this.options.videoProviders,
        mode: "edit"
      });
      if (!result?.source) return;
      visualNode.dataset.wysimeSource = encodeVisualSource(result.source);
      await this.hydrateVisuals();
      this.sync();
      return;
    }
    const kind = visualNode.dataset.wysimeKind === "mermaid" ? "mermaid" : "chart";
    if ((kind === "chart" && !this.options.charts) || (kind === "mermaid" && !this.options.diagrams)) return;
    const source = decodeVisualSource(visualNode.dataset.wysimeSource || "");
    const result = await (this.options.visualDialog || openVisualDialog)({
      locale: this.options.locale,
      visualRuntime: this.options.visualRuntime,
      initial: { kind, source },
      mode: "edit"
    });
    if (!result?.source || !["chart", "mermaid"].includes(result.kind)) return;
    if ((result.kind === "chart" && !this.options.charts) || (result.kind === "mermaid" && !this.options.diagrams)) return;
    visualNode.dataset.wysimeKind = result.kind;
    visualNode.dataset.wysimeSource = encodeVisualSource(result.source);
    visualNode.classList.toggle("wysime-chart", result.kind === "chart");
    visualNode.classList.toggle("wysime-mermaid", result.kind === "mermaid");
    await this.hydrateVisuals();
    this.sync();
  }

  async uploadAndInsertImage(file) {
    try {
      this.validateImage(file);
      if (typeof this.options.uploadImage !== "function") {
        throw new Error(this.messages.image.uploadMissing);
      }
      const result = await this.options.uploadImage(file, this);
      const normalized = typeof result === "string" ? { url: result, alt: file.name } : result;
      if (!normalized?.url || !isAllowedImageUrl(normalized.url, this.options.sanitizeOptions)) {
        throw new Error(this.messages.image.uploadInvalidUrl);
      }
      const alt = normalized.alt || normalized.filename || file.name || this.messages.image.defaultAlt;
      const width = normalizeImageWidth(normalized.width || "") || "60%";
      this.insertHtml(`<img src="${escapeAttribute(normalized.url)}" alt="${escapeAttribute(alt)}" style="${imageLayoutStyle({ width })}">`);
      return normalized;
    } catch (error) {
      const size = Math.round(this.options.maxImageBytes / 1024 / 1024);
      await showErrorDialog(error.message || this.messages.image.uploadFailed, {
        title: this.messages.image.uploadDialogTitle,
        details: this.messages.image.details(size),
        locale: this.options.locale
      });
      return null;
    }
  }

  validateImage(file) {
    if (!file) throw new Error(this.messages.image.noFile);
    if (!this.options.acceptedImageTypes.includes(file.type)) {
      throw new Error(this.messages.image.unsupported);
    }
    if (file.size > this.options.maxImageBytes) {
      throw new Error(this.messages.image.tooLarge(Math.round(this.options.maxImageBytes / 1024 / 1024)));
    }
  }

  /** Opens the image management dialog and applies the result to the image. */
  async editImage(image) {
    if (!image || !this.editor.contains(image) || this.options.readOnly) return null;
    this.closeImageControls();
    const result = await (this.options.imageDialog || openImagePropertiesDialog)(image, {
      locale: this.options.locale,
      sanitizeOptions: this.options.sanitizeOptions
    });
    if (!result || !image.isConnected) return null;
    this.applyImageProperties(image, result);
    return result;
  }

  applyImageProperties(image, { alt, title, width, align, href, src } = {}) {
    if (alt !== undefined) image.alt = String(alt || this.messages.image.defaultAlt);
    if (title !== undefined) {
      if (title) image.title = String(title);
      else image.removeAttribute("title");
    }
    if (src && src !== image.getAttribute("src") && isAllowedImageUrl(src, this.options.sanitizeOptions)) {
      image.setAttribute("src", src);
    }
    if (width !== undefined || align !== undefined) {
      const style = imageLayoutStyle({ width: width || "", align: align || "" });
      if (style) image.setAttribute("style", style);
      else image.removeAttribute("style");
    }
    if (href !== undefined) {
      const parentLink = image.parentElement?.tagName === "A" ? image.parentElement : null;
      if (href && isAllowedLinkUrl(href, this.options.sanitizeOptions)) {
        if (parentLink) parentLink.setAttribute("href", href);
        else {
          const link = document.createElement("a");
          link.setAttribute("href", href);
          image.replaceWith(link);
          link.appendChild(image);
        }
      } else if (!href && parentLink && parentLink.childNodes.length === 1) {
        parentLink.replaceWith(image);
      }
    }
    this.sync();
    return this;
  }

  openImageControls(image) {
    if (!image || this.options.readOnly) return;
    this.closeImageControls();
    this.activeImage = image;
    const m = this.messages.image;
    const popover = document.createElement("div");
    popover.className = "wysime-popover wysime-image-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", m.propertiesTitle);
    popover.innerHTML = `
      <div class="wysime-popover-actions">
        <button type="button" data-image-action="edit" title="${escapeAttribute(m.edit)}" aria-label="${escapeAttribute(m.edit)}">${icons.pencil}<span>${escapeHtml(m.edit)}</span></button>
        <button type="button" class="wysime-popover-danger" data-image-action="delete" title="${escapeAttribute(m.remove)}" aria-label="${escapeAttribute(m.remove)}">${icons.trash}</button>
      </div>`;
    popover.addEventListener("mousedown", (event) => {
      if (event.target.closest("button")) event.preventDefault();
    });
    popover.addEventListener("click", async (event) => {
      const action = event.target.closest("[data-image-action]")?.dataset.imageAction;
      const target = this.activeImage;
      if (!action || !target) return;
      if (action === "edit") await this.editImage(target);
      if (action === "delete") {
        this.closeImageControls();
        const link = target.parentElement?.tagName === "A" && target.parentElement.childNodes.length === 1 ? target.parentElement : null;
        (link || target).remove();
        this.sync();
      }
    });
    document.body.appendChild(popover);
    this.imagePopover = popover;
    image.setAttribute("data-wysime-active-image", "");
    this.positionImageControls();
  }

  positionImageControls() {
    if (!this.imagePopover || !this.activeImage?.isConnected) return;
    this.positionPopover(this.imagePopover, this.activeImage);
  }

  closeImageControls() {
    this.activeImage?.removeAttribute("data-wysime-active-image");
    this.imagePopover?.remove();
    this.imagePopover = null;
    this.activeImage = null;
  }

  insertHtml(html, range = this.cloneSavedRange()) {
    if (this.mode === "markdown") this.setMode("wysiwyg", { focus: false });
    const safe = sanitizeHtml(html, this.options.sanitizeOptions);
    const actionRange = range?.cloneRange?.() || range;
    this.restoreSelection(actionRange);
    this.savedRange = insertHtmlAtRange(this.editor, safe, actionRange);
    this.saveSelection();
    this.sync();
    return this;
  }

  insertMarkdown(markdown) {
    if (this.mode === "markdown") {
      const area = this.markdownSource;
      const start = area.selectionStart ?? area.value.length;
      const end = area.selectionEnd ?? start;
      area.setRangeText(String(markdown ?? ""), start, end, "end");
      this.autoSizeMarkdownSource();
      this.emitChange(area.value);
      return this;
    }
    const result = this.insertHtml(markdownToHtml(markdown, this.renderOptions()));
    this.hydrateVisuals();
    return result;
  }

  renderOptions() {
    return {
      sanitizerOptions: this.options.sanitizeOptions,
      equations: this.options.equations,
      charts: this.options.charts,
      diagrams: this.options.diagrams,
      videos: this.options.videos,
      videoProviders: this.options.videoProviders
    };
  }

  async hydrateVisuals() {
    await hydrateVisuals(this.editor, {
      equations: this.options.equations,
      charts: this.options.charts,
      diagrams: this.options.diagrams,
      videos: this.options.videos,
      videoProviders: this.options.videoProviders,
      visualRuntime: this.options.visualRuntime,
      locale: this.options.locale
    });
    return this;
  }

  saveSelection() {
    const range = captureRange(this.editor);
    if (range) this.savedRange = range;
    return this.savedRange;
  }

  cloneSavedRange() {
    return this.savedRange?.cloneRange?.() || null;
  }

  restoreSelection(range = this.savedRange) {
    return restoreRange(this.editor, range);
  }

  getTableHeaderModes(table) {
    const rows = Array.from(table.rows || []);
    if (!rows.length) return { headerRow: false, headerColumn: false };
    const headerRow = Array.from(rows[0].cells || []).length > 0
      && Array.from(rows[0].cells || []).every((cell) => cell.tagName === "TH");
    const bodyRows = rows.slice(headerRow ? 1 : 0);
    const headerColumn = bodyRows.length > 0
      && bodyRows.every((row) => row.cells[0]?.tagName === "TH");
    return { headerRow, headerColumn };
  }

  replaceTableCellTag(cell, tagName) {
    if (!cell || cell.tagName === tagName) return cell;
    const replacement = document.createElement(tagName.toLowerCase());
    for (const attribute of Array.from(cell.attributes)) replacement.setAttribute(attribute.name, attribute.value);
    while (cell.firstChild) replacement.appendChild(cell.firstChild);
    cell.replaceWith(replacement);
    return replacement;
  }

  applyTableHeaderModes(table, { headerRow = false, headerColumn = false } = {}) {
    const rows = Array.from(table.rows || []);
    if (!rows.length) return;

    let body = table.tBodies[0];
    if (!body) body = table.createTBody();

    let head = table.tHead;
    if (headerRow && !head) head = table.createTHead();

    rows.forEach((row, rowIndex) => {
      if (headerRow && rowIndex === 0) head.appendChild(row);
      else body.appendChild(row);

      Array.from(row.cells || []).forEach((cell, columnIndex) => {
        const shouldBeHeader = (headerRow && rowIndex === 0) || (headerColumn && columnIndex === 0);
        this.replaceTableCellTag(cell, shouldBeHeader ? "TH" : "TD");
      });
    });

    if (!headerRow && table.tHead) table.tHead.remove();
    Array.from(table.tBodies).slice(1).forEach((extraBody) => {
      while (extraBody.firstChild) body.appendChild(extraBody.firstChild);
      extraBody.remove();
    });
  }

  tableCellPosition(table, cell) {
    const rows = Array.from(table.rows || []);
    const row = cell?.closest?.("tr") || rows[0] || null;
    const rowIndex = Math.max(0, rows.indexOf(row));
    const columnIndex = Math.max(0, Array.from(row?.cells || []).indexOf(cell));
    return { row, rowIndex, columnIndex };
  }

  addTableRow(table, cell) {
    const rows = Array.from(table.rows || []);
    if (!rows.length) return;
    const modes = this.getTableHeaderModes(table);
    const { row, rowIndex } = this.tableCellPosition(table, cell);
    const columnCount = Math.max(...rows.map((item) => item.cells.length), 1);
    const newRow = document.createElement("tr");
    for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
      const tag = modes.headerColumn && columnIndex === 0 ? "th" : "td";
      const newCell = document.createElement(tag);
      newCell.textContent = "";
      newRow.appendChild(newCell);
    }

    const nextRow = rows[rowIndex + 1];
    if (nextRow) nextRow.parentNode.insertBefore(newRow, nextRow);
    else (table.tBodies[0] || table.createTBody()).appendChild(newRow);
    this.applyTableHeaderModes(table, modes);
    this.activeTableCell = newRow.cells[Math.min(this.tableCellPosition(table, cell).columnIndex, newRow.cells.length - 1)] || newRow.cells[0];
  }

  removeTableRow(table, cell) {
    const rows = Array.from(table.rows || []);
    if (rows.length <= 1) return;
    const modes = this.getTableHeaderModes(table);
    const { row, rowIndex, columnIndex } = this.tableCellPosition(table, cell);
    row?.remove();
    this.applyTableHeaderModes(table, modes);
    const remainingRows = Array.from(table.rows || []);
    const nextRow = remainingRows[Math.min(rowIndex, remainingRows.length - 1)];
    this.activeTableCell = nextRow?.cells[Math.min(columnIndex, Math.max(0, nextRow.cells.length - 1))] || null;
  }

  addTableColumn(table, cell) {
    const rows = Array.from(table.rows || []);
    if (!rows.length) return;
    const modes = this.getTableHeaderModes(table);
    const { columnIndex } = this.tableCellPosition(table, cell);
    rows.forEach((row, rowIndex) => {
      const insertionIndex = Math.min(columnIndex + 1, row.cells.length);
      const shouldBeHeader = (modes.headerRow && rowIndex === 0) || (modes.headerColumn && insertionIndex === 0);
      const newCell = document.createElement(shouldBeHeader ? "th" : "td");
      newCell.textContent = "";
      const reference = row.cells[insertionIndex] || null;
      row.insertBefore(newCell, reference);
    });
    this.applyTableHeaderModes(table, modes);
    const activeRow = this.activeTableCell?.closest("tr") || rows[0];
    this.activeTableCell = activeRow?.cells[Math.min(columnIndex + 1, activeRow.cells.length - 1)] || null;
  }

  removeTableColumn(table, cell) {
    const rows = Array.from(table.rows || []);
    if (!rows.length) return;
    const maxColumns = Math.max(...rows.map((row) => row.cells.length), 0);
    if (maxColumns <= 1) return;
    const modes = this.getTableHeaderModes(table);
    const { columnIndex } = this.tableCellPosition(table, cell);
    rows.forEach((row) => row.cells[columnIndex]?.remove());
    this.applyTableHeaderModes(table, modes);
    const activeRow = this.activeTableCell?.closest("tr") || table.rows[0];
    this.activeTableCell = activeRow?.cells[Math.min(columnIndex, Math.max(0, activeRow.cells.length - 1))] || null;
  }

  openTableControls(table, cell = null) {
    if (!table || this.options.readOnly) return;
    this.closeTableControls();
    this.activeTable = table;
    this.activeTableCell = cell || table.querySelector("th,td");
    const messages = this.messages.table;
    const common = this.messages.common;
    const colors = this.messages.colors;
    const modes = this.getTableHeaderModes(table);
    const tableColors = this.options.tableColors !== false;

    const popover = document.createElement("div");
    popover.className = "wysime-popover wysime-table-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", messages.actions);
    popover.innerHTML = `
      <div class="wysime-table-popover-actions wysime-popover-actions">
        <button type="button" data-table-action="add-row" title="${escapeAttribute(messages.addRow)}">+R</button>
        <button type="button" data-table-action="remove-row" title="${escapeAttribute(messages.removeRow)}">−R</button>
        <button type="button" data-table-action="add-column" title="${escapeAttribute(messages.addColumn)}">+C</button>
        <button type="button" data-table-action="remove-column" title="${escapeAttribute(messages.removeColumn)}">−C</button>
        ${tableColors ? `<button type="button" data-table-action="background" title="${escapeAttribute(messages.background)}" aria-label="${escapeAttribute(messages.background)}" aria-expanded="false">${icons.tableColor}</button>` : ""}
        <button type="button" data-table-action="edit" title="${escapeAttribute(messages.edit)}">✎</button>
        <button type="button" class="wysime-table-delete wysime-popover-danger" data-table-action="delete" title="${escapeAttribute(messages.deleteTable)}">×</button>
      </div>
      <div class="wysime-table-popover-edit wysime-hidden" data-table-edit-panel>
        <strong>${escapeHtml(messages.editTitle)}</strong>
        <label class="wysime-check"><input type="checkbox" data-table-header-row${modes.headerRow ? " checked" : ""}> ${escapeHtml(messages.headerRow)}</label>
        <label class="wysime-check"><input type="checkbox" data-table-header-column${modes.headerColumn ? " checked" : ""}> ${escapeHtml(messages.headerColumn)}</label>
        <button type="button" class="wysime-button wysime-button-primary" data-table-action="apply-options">${escapeHtml(common.apply)}</button>
      </div>
      ${tableColors ? `
      <div class="wysime-table-popover-edit wysime-table-color-panel wysime-hidden" data-table-color-panel>
        <strong>${escapeHtml(messages.backgroundTitle)}</strong>
        <label class="wysime-table-scope">${escapeHtml(messages.scope)}
          <select data-table-color-scope>
            <option value="cell">${escapeHtml(messages.scopeCell)}</option>
            <option value="row">${escapeHtml(messages.scopeRow)}</option>
            <option value="column">${escapeHtml(messages.scopeColumn)}</option>
            <option value="table">${escapeHtml(messages.scopeTable)}</option>
          </select>
        </label>
        <div class="wysime-swatches">${this.options.tablePalette.map((color) => `<button type="button" class="wysime-swatch" data-table-color="${color}" style="--wysime-swatch:${color}" title="${escapeAttribute(colors.swatch(color))}" aria-label="${escapeAttribute(colors.swatch(color))}"></button>`).join("")}</div>
        <div class="wysime-color-actions">
          <button type="button" class="wysime-color-none" data-table-color="">${escapeHtml(colors.remove)}</button>
          <label class="wysime-color-custom">${escapeHtml(colors.custom)}<input type="color" data-table-color-custom value="${this.options.tablePalette[0]}" aria-label="${escapeAttribute(`${messages.backgroundTitle} – ${colors.custom}`)}"></label>
        </div>
      </div>` : ""}`;

    const scopeValue = () => popover.querySelector("[data-table-color-scope]")?.value || "cell";
    popover.addEventListener("mousedown", (event) => {
      if (event.target.closest("button")) event.preventDefault();
    });
    popover.querySelector("[data-table-color-custom]")?.addEventListener("change", (event) => {
      if (!this.activeTable) return;
      this.applyTableBackground(this.activeTable, this.activeTableCell, scopeValue(), event.target.value);
      this.positionTableControls();
    });
    popover.addEventListener("click", (event) => {
      const colorButton = event.target.closest("[data-table-color]");
      if (colorButton && this.activeTable) {
        this.applyTableBackground(this.activeTable, this.activeTableCell, scopeValue(), colorButton.dataset.tableColor || null);
        this.positionTableControls();
        return;
      }
      const action = event.target.closest("[data-table-action]")?.dataset.tableAction;
      if (!action || !this.activeTable) return;
      if (action === "add-row") this.addTableRow(this.activeTable, this.activeTableCell);
      if (action === "remove-row") this.removeTableRow(this.activeTable, this.activeTableCell);
      if (action === "add-column") this.addTableColumn(this.activeTable, this.activeTableCell);
      if (action === "remove-column") this.removeTableColumn(this.activeTable, this.activeTableCell);
      if (action === "edit") {
        popover.querySelector("[data-table-color-panel]")?.classList.add("wysime-hidden");
        popover.querySelector("[data-table-edit-panel]")?.classList.toggle("wysime-hidden");
      }
      if (action === "background") {
        popover.querySelector("[data-table-edit-panel]")?.classList.add("wysime-hidden");
        const panel = popover.querySelector("[data-table-color-panel]");
        panel?.classList.toggle("wysime-hidden");
        event.target.closest("button")?.setAttribute("aria-expanded", String(!panel?.classList.contains("wysime-hidden")));
      }
      if (action === "apply-options") {
        this.applyTableHeaderModes(this.activeTable, {
          headerRow: popover.querySelector("[data-table-header-row]").checked,
          headerColumn: popover.querySelector("[data-table-header-column]").checked
        });
        popover.querySelector("[data-table-edit-panel]")?.classList.add("wysime-hidden");
      }
      if (action === "delete") {
        const deleted = this.activeTable;
        this.closeTableControls();
        deleted.remove();
        this.sync();
        return;
      }
      this.markActiveCell();
      this.sync();
      this.positionTableControls();
    });

    document.body.appendChild(popover);
    this.tablePopover = popover;
    table.classList.add("wysime-table-active");
    this.markActiveCell();
    this.positionTableControls();
  }

  markActiveCell() {
    this.editor.querySelectorAll("[data-wysime-active-cell]").forEach((node) => node.removeAttribute("data-wysime-active-cell"));
    if (this.activeTableCell?.isConnected) this.activeTableCell.setAttribute("data-wysime-active-cell", "");
  }

  /**
   * Sets (or clears with `color = null`) the background colour of the active cell, its row,
   * its column or the whole table. Colours are stored on cells so Markdown keeps them in an HTML table.
   */
  applyTableBackground(table, cell, scope = "cell", color = null) {
    if (!table || this.options.readOnly || this.options.tableColors === false) return this;
    const safeColor = color ? normalizeColor(color) : null;
    if (color && !safeColor) return this;
    const rows = Array.from(table.rows || []);
    const { row, columnIndex } = this.tableCellPosition(table, cell);
    let cells = [];
    if (scope === "table") cells = rows.flatMap((item) => Array.from(item.cells));
    else if (scope === "row") cells = Array.from(row?.cells || []);
    else if (scope === "column") cells = rows.map((item) => item.cells[columnIndex]).filter(Boolean);
    else cells = cell ? [cell] : [];
    cells.forEach((target) => {
      if (safeColor) target.style.backgroundColor = safeColor;
      else target.style.removeProperty("background-color");
      if (!target.getAttribute("style")) target.removeAttribute("style");
    });
    if (safeColor) this.host.style.setProperty("--wysime-current-table-color", safeColor);
    this.sync();
    return this;
  }

  positionPopover(popover, anchor) {
    const rect = anchor.getBoundingClientRect();
    const contentRect = this.content?.getBoundingClientRect?.();
    const outside = contentRect && (rect.bottom < contentRect.top || rect.top > contentRect.bottom);
    popover.style.visibility = outside ? "hidden" : "";
    const popoverRect = popover.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - popoverRect.width - margin);
    const left = Math.min(Math.max(rect.left, margin), maxLeft);
    const preferredTop = rect.bottom + margin;
    const top = preferredTop + popoverRect.height <= window.innerHeight - margin
      ? preferredTop
      : Math.max(margin, rect.top - popoverRect.height - margin);
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  positionTableControls() {
    if (!this.tablePopover || !this.activeTable?.isConnected) return;
    this.positionPopover(this.tablePopover, this.activeTable);
  }

  positionPopovers() {
    this.positionTableControls();
    this.positionImageControls();
  }

  closeTableControls() {
    this.activeTable?.classList.remove("wysime-table-active");
    this.editor?.querySelectorAll("[data-wysime-active-cell]").forEach((node) => node.removeAttribute("data-wysime-active-cell"));
    this.tablePopover?.remove();
    this.tablePopover = null;
    this.activeTable = null;
    this.activeTableCell = null;
  }

  renderMarkdown(markdown) {
    this.closeTableControls();
    this.closeImageControls();
    this.editor.innerHTML = markdownToHtml(markdown, this.renderOptions()) || "<p><br></p>";
    this.hydrateVisuals();
    this.editor.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => checkbox.removeAttribute("disabled"));
  }

  refresh() {
    if (this.destroyed || this.syncing) return this;
    const markdown = this.source ? this.source.value : this._value || "";
    this._value = markdown;
    if (this.mode === "markdown") {
      this.markdownSource.value = markdown;
      this.autoSizeMarkdownSource();
      return this;
    }
    this.renderMarkdown(markdown);
    return this;
  }

  /** Stores the Markdown, updates the source textarea and notifies listeners. */
  emitChange(markdown, { emit = true } = {}) {
    this.syncing = true;
    this._value = markdown;
    if (this.source) {
      this.source.value = markdown;
      if (emit) this.source.dispatchEvent(new Event("input", { bubbles: true }));
    }
    this.syncing = false;

    if (emit) {
      if (typeof this.options.onChange === "function") this.options.onChange(markdown, this);
      this.host.dispatchEvent(new CustomEvent("wysime:change", { bubbles: true, detail: { markdown, editor: this } }));
    }
    return markdown;
  }

  sync({ emit = true } = {}) {
    if (this.destroyed) return "";
    const markdown = this.mode === "markdown"
      ? this.markdownSource.value
      : htmlToMarkdown(this.editor, { sanitizerOptions: this.options.sanitizeOptions });
    return this.emitChange(markdown, { emit });
  }

  getMarkdown() {
    return this.sync({ emit: false });
  }

  setMarkdown(markdown, { emit = true } = {}) {
    const value = String(markdown ?? "");
    this._value = value;
    if (this.source) this.source.value = value;
    this.renderMarkdown(value);
    if (this.mode === "markdown") {
      this.markdownSource.value = value;
      this.autoSizeMarkdownSource();
    }
    if (emit) this.sync({ emit: true });
    return this;
  }

  getHtml() {
    if (this.mode === "markdown") {
      const container = document.createElement("div");
      container.innerHTML = markdownToHtml(this.markdownSource.value, this.renderOptions());
      return sanitizeHtml(container.innerHTML, this.options.sanitizeOptions);
    }
    const clone = this.editor.cloneNode(true);
    clone.querySelectorAll("[data-wysime-ui]").forEach((node) => node.remove());
    resetVideoNodes(clone, { videoProviders: this.options.videoProviders });
    return sanitizeHtml(clone.innerHTML, this.options.sanitizeOptions);
  }

  focus() {
    if (this.mode === "markdown") {
      this.markdownSource.focus();
      return this;
    }
    this.editor.focus();
    if (!this.savedRange) {
      const range = document.createRange();
      range.selectNodeContents(this.editor);
      range.collapse(false);
      this.savedRange = range;
      restoreRange(this.editor, range);
    }
    return this;
  }

  setReadOnly(readOnly = true) {
    this.options.readOnly = Boolean(readOnly);
    if (this.options.readOnly) {
      if (this.mode === "markdown") this.setMode("wysiwyg", { focus: false });
      this.closeTableControls();
      this.closeImageControls();
    }
    this.editor.contentEditable = this.options.readOnly ? "false" : "true";
    this.markdownSource.readOnly = this.options.readOnly;
    this.host.classList.toggle("wysime-readonly", this.options.readOnly);
    return this;
  }

  destroy() {
    if (this.destroyed) return;
    if (this.mode === "markdown") this.sync({ emit: false });
    this.destroyed = true;
    this.closeTableControls();
    this.closeImageControls();
    this.abortController.abort();
    this.host.remove();
    if (this.source) {
      this.source.classList.remove("wysime-source-hidden");
      this.mount.remove();
    }
  }
}
