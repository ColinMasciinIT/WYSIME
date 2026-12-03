/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
import {
  escapeHtml,
  escapeAttribute,
  isAllowedImageUrl,
  isAllowedLinkUrl,
  normalizeImageWidth,
  normalizeImageAlign,
  readImageLayout
} from "./sanitize.js";
import { getMessages } from "./i18n.js";
import { splitChartSource } from "./visuals.js";
import { resolveVideoUrl, parseVideoSource, buildVideoSource, VIDEO_PROVIDERS, VIDEO_PROVIDER_LABELS } from "./video.js";

function openNativeDialog(dialog) {
  document.body.appendChild(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeNativeDialog(dialog) {
  if (typeof dialog.close === "function" && dialog.open) dialog.close();
  dialog.remove();
}

export function openDialog({ title, body, confirmLabel = "Insert", cancelLabel = "Cancel", className = "", onMount = null, onClose = null, validate = null, locale = "fr" }) {
  const messages = getMessages(locale);
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = `wysime-dialog ${className}`.trim();
    dialog.setAttribute("aria-labelledby", `wysime-dialog-title-${Date.now()}`);
    dialog.innerHTML = `
      <form method="dialog" class="wysime-dialog-card">
        <div class="wysime-dialog-header">
          <h2 id="${dialog.getAttribute("aria-labelledby")}">${escapeHtml(title)}</h2>
          <button type="button" class="wysime-dialog-close" aria-label="${escapeAttribute(messages.common.close)}">&times;</button>
        </div>
        <div class="wysime-dialog-body">${body}<p class="wysime-dialog-error wysime-hidden" role="alert" data-dialog-error></p></div>
        <div class="wysime-dialog-actions">
          ${cancelLabel ? `<button type="button" class="wysime-button wysime-button-secondary" data-cancel>${escapeHtml(cancelLabel)}</button>` : ""}
          ${confirmLabel ? `<button type="button" class="wysime-button wysime-button-primary" data-confirm>${escapeHtml(confirmLabel)}</button>` : ""}
        </div>
      </form>`;

    const finish = (value) => {
      try {
        if (typeof onClose === "function") onClose(dialog, value);
      } finally {
        closeNativeDialog(dialog);
        resolve(value);
      }
    };

    dialog.querySelector(".wysime-dialog-close").addEventListener("click", () => finish(null));
    dialog.querySelector("[data-cancel]")?.addEventListener("click", () => finish(null));
    dialog.querySelector("[data-confirm]")?.addEventListener("click", () => {
      const problem = typeof validate === "function" ? validate(dialog) : "";
      const errorNode = dialog.querySelector("[data-dialog-error]");
      if (problem) {
        errorNode.textContent = problem;
        errorNode.classList.remove("wysime-hidden");
        return;
      }
      errorNode?.classList.add("wysime-hidden");
      finish(dialog);
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(null);
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) finish(null);
    });

    openNativeDialog(dialog);
    if (typeof onMount === "function") onMount(dialog);
    queueMicrotask(() => dialog.querySelector("input,select,textarea,button")?.focus());
  });
}

export async function openMarkdownPreviewDialog(markdown = "", { locale = "fr" } = {}) {
  const messages = getMessages(locale);
  await openDialog({
    title: messages.markdownPreview.title,
    confirmLabel: messages.common.close,
    cancelLabel: null,
    className: "wysime-markdown-dialog",
    locale,
    body: `
      <div class="wysime-markdown-preview-wrap">
        <p class="wysime-dialog-help">${escapeHtml(messages.markdownPreview.help)}</p>
        <textarea class="wysime-markdown-preview" data-markdown-preview readonly spellcheck="false" aria-label="${escapeAttribute(messages.markdownPreview.aria)}">${escapeHtml(markdown)}</textarea>
      </div>`,
    onMount(dialog) {
      const preview = dialog.querySelector("[data-markdown-preview]");
      if (preview) {
        preview.focus();
        preview.setSelectionRange(0, 0);
      }
    }
  });
}

export async function showErrorDialog(message, { title = "", details = "", locale = "fr" } = {}) {
  const messages = getMessages(locale);
  await openDialog({
    title: title || messages.error.title,
    body: `<div class="wysime-error"><strong>${escapeHtml(message)}</strong>${details ? `<p>${escapeHtml(details)}</p>` : ""}</div>`,
    confirmLabel: messages.common.understood,
    cancelLabel: messages.common.close,
    locale
  });
}

export async function openCodeDialog(selection = "", { locale = "fr" } = {}) {
  const messages = getMessages(locale);
  const dialog = await openDialog({
    title: messages.code.title,
    confirmLabel: messages.common.insert,
    cancelLabel: messages.common.cancel,
    locale,
    body: `
      <div class="wysime-form-grid">
        <label>${escapeHtml(messages.code.language)}
          <select data-language>
            <option value="">${escapeHtml(messages.code.text)}</option>
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="python">Python</option>
            <option value="powershell">PowerShell</option>
            <option value="bash">Bash</option>
            <option value="html">HTML</option>
            <option value="css">CSS</option>
            <option value="sql">SQL</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
          </select>
        </label>
        <label class="wysime-field-wide">${escapeHtml(messages.code.code)}
          <textarea data-code rows="10" placeholder="${escapeAttribute(messages.code.placeholder)}">${escapeHtml(selection)}</textarea>
        </label>
      </div>`
  });
  if (!dialog) return null;
  return {
    language: dialog.querySelector("[data-language]").value,
    code: dialog.querySelector("[data-code]").value
  };
}

export async function openTableDialog({ locale = "fr" } = {}) {
  const messages = getMessages(locale);
  const dialog = await openDialog({
    title: messages.table.insertTitle,
    confirmLabel: messages.common.insert,
    cancelLabel: messages.common.cancel,
    locale,
    body: `
      <div class="wysime-form-grid">
        <label>${escapeHtml(messages.table.rows)}<input data-rows type="number" min="1" max="50" value="3"></label>
        <label>${escapeHtml(messages.table.columns)}<input data-cols type="number" min="1" max="20" value="3"></label>
        <label class="wysime-check"><input data-header-row type="checkbox" checked> ${escapeHtml(messages.table.headerRow)}</label>
        <label class="wysime-check"><input data-header-col type="checkbox"> ${escapeHtml(messages.table.headerColumn)}</label>
      </div>`
  });
  if (!dialog) return null;
  return {
    rows: Math.max(1, Math.min(50, Number(dialog.querySelector("[data-rows]").value) || 3)),
    cols: Math.max(1, Math.min(20, Number(dialog.querySelector("[data-cols]").value) || 3)),
    headerRow: dialog.querySelector("[data-header-row]").checked,
    headerColumn: dialog.querySelector("[data-header-col]").checked
  };
}

export async function openLinkDialog(selection = "", options = {}) {
  const locale = options.locale || "fr";
  const messages = getMessages(locale);
  const internalLinks = Array.isArray(options.internalLinks) ? options.internalLinks : [];
  const internalOptions = internalLinks
    .map((item) => `<option value="${escapeAttribute(item.href || "")}">${escapeHtml(item.label || item.href || messages.link.defaultLabel)}</option>`)
    .join("");
  const hasInternal = Boolean(internalOptions);

  const dialog = await openDialog({
    title: messages.link.title,
    confirmLabel: messages.common.insert,
    cancelLabel: messages.common.cancel,
    locale,
    body: `
      <div class="wysime-form-grid">
        <label>${escapeHtml(messages.link.type)}
          <select data-link-type>
            <option value="external">${escapeHtml(messages.link.external)}</option>
            ${hasInternal ? `<option value="internal">${escapeHtml(messages.link.internal)}</option>` : ""}
          </select>
        </label>
        <label class="wysime-field-wide" data-external>URL<input data-url type="text" placeholder="https://"></label>
        ${hasInternal ? `<label class="wysime-field-wide wysime-hidden" data-internal>${escapeHtml(messages.link.internal)}<select data-internal-select>${internalOptions}</select></label>` : ""}
        <label class="wysime-field-wide">${escapeHtml(messages.link.displayText)}<input data-label type="text" value="${escapeAttribute(selection || messages.link.defaultLabel)}"></label>
        <label class="wysime-field-wide">${escapeHtml(messages.link.tooltip)}<input data-title type="text" placeholder="${escapeAttribute(messages.link.tooltipPlaceholder)}"></label>
      </div>`,
    onMount(currentDialog) {
      const typeSelect = currentDialog.querySelector("[data-link-type]");
      const update = () => {
        currentDialog.querySelector("[data-external]")?.classList.toggle("wysime-hidden", typeSelect.value !== "external");
        currentDialog.querySelector("[data-internal]")?.classList.toggle("wysime-hidden", typeSelect.value !== "internal");
      };
      typeSelect.addEventListener("change", update);
      update();
    }
  });
  if (!dialog) return null;

  const type = dialog.querySelector("[data-link-type]").value;
  const href = type === "internal"
    ? dialog.querySelector("[data-internal-select]")?.value || ""
    : dialog.querySelector("[data-url]").value.trim();
  return {
    href,
    label: dialog.querySelector("[data-label]").value.trim() || href,
    title: dialog.querySelector("[data-title]").value.trim()
  };
}

export async function openCalloutDialog(selection = "", { locale = "fr" } = {}) {
  const messages = getMessages(locale);
  const dialog = await openDialog({
    title: messages.callout.title,
    confirmLabel: messages.common.insert,
    cancelLabel: messages.common.cancel,
    locale,
    body: `
      <div class="wysime-form-grid">
        <label>${escapeHtml(messages.callout.type)}
          <select data-callout-type>
            <option value="info">${escapeHtml(messages.callout.info)}</option>
            <option value="attention">${escapeHtml(messages.callout.attention)}</option>
            <option value="succes">${escapeHtml(messages.callout.success)}</option>
            <option value="critique">${escapeHtml(messages.callout.critical)}</option>
            <option value="danger">${escapeHtml(messages.callout.danger)}</option>
          </select>
        </label>
        <label class="wysime-field-wide">${escapeHtml(messages.callout.optionalTitle)}<input data-callout-title type="text" placeholder="${escapeAttribute(messages.callout.titlePlaceholder)}"></label>
        <label class="wysime-field-wide">${escapeHtml(messages.callout.content)}<textarea data-callout-content rows="6" placeholder="${escapeAttribute(messages.callout.contentPlaceholder)}">${escapeHtml(selection)}</textarea></label>
      </div>`
  });
  if (!dialog) return null;
  return {
    type: dialog.querySelector("[data-callout-type]").value,
    title: dialog.querySelector("[data-callout-title]").value.trim(),
    content: dialog.querySelector("[data-callout-content]").value.trim() || messages.callout.defaultContent
  };
}

export async function openStepsDialog(selection = "", { locale = "fr" } = {}) {
  const messages = getMessages(locale);
  const dialog = await openDialog({
    title: messages.steps.title,
    confirmLabel: messages.common.insert,
    cancelLabel: messages.common.cancel,
    locale,
    body: `
      <div class="wysime-form-grid">
        <p class="wysime-field-wide wysime-dialog-help">${escapeHtml(messages.steps.help)}</p>
        <label class="wysime-field-wide">${escapeHtml(messages.steps.steps)}<textarea data-steps rows="8" placeholder="${escapeAttribute(messages.steps.placeholder)}">${escapeHtml(selection)}</textarea></label>
      </div>`
  });
  if (!dialog) return null;
  return dialog.querySelector("[data-steps]").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export async function openImagePropertiesDialog(image, { locale = "fr", sanitizeOptions = {} } = {}) {
  const messages = getMessages(locale);
  const m = messages.image;
  const layout = readImageLayout(image);
  const currentWidth = layout.width;
  const sizeMode = currentWidth.endsWith("%") ? "percent" : currentWidth.endsWith("px") ? "pixels" : "original";
  const widthNumber = currentWidth ? parseInt(currentWidth, 10) : "";
  const link = image.parentElement?.tagName === "A" ? image.parentElement.getAttribute("href") || "" : "";
  const src = image.getAttribute("src") || "";
  const naturalWidth = Number(image.naturalWidth) || 0;
  const naturalHeight = Number(image.naturalHeight) || 0;
  const align = layout.align || "left";
  const alignOptions = [
    ["left", m.alignLeft],
    ["center", m.alignCenter],
    ["right", m.alignRight],
    ["float-left", m.floatLeft],
    ["float-right", m.floatRight]
  ];

  const readWidth = (dialog) => {
    const mode = dialog.querySelector("[data-size-mode]").value;
    if (mode === "original") return "";
    const amount = String(dialog.querySelector("[data-width-value]").value || "").trim();
    return normalizeImageWidth(`${amount}${mode === "percent" ? "%" : "px"}`) || null;
  };

  const dialog = await openDialog({
    title: m.propertiesTitle,
    confirmLabel: messages.common.apply,
    cancelLabel: messages.common.cancel,
    className: "wysime-image-dialog",
    locale,
    body: `
      <div class="wysime-image-dialog-layout">
        <figure class="wysime-image-dialog-preview">
          <img data-image-preview src="${escapeAttribute(src)}" alt="">
          <figcaption data-natural-size>${naturalWidth && naturalHeight ? escapeHtml(m.naturalSize(naturalWidth, naturalHeight)) : ""}</figcaption>
        </figure>
        <div class="wysime-form-grid">
          <label class="wysime-field-wide">${escapeHtml(m.alt)}<input data-alt type="text" maxlength="300" value="${escapeAttribute(image.getAttribute("alt") || m.defaultAlt)}"><small class="wysime-field-help">${escapeHtml(m.altHelp)}</small></label>
          <label class="wysime-field-wide">${escapeHtml(m.title)}<input data-title type="text" maxlength="300" value="${escapeAttribute(image.getAttribute("title") || "")}"></label>
          <label>${escapeHtml(m.size)}
            <select data-size-mode>
              <option value="original"${sizeMode === "original" ? " selected" : ""}>${escapeHtml(m.sizeOriginal)}</option>
              <option value="percent"${sizeMode === "percent" ? " selected" : ""}>${escapeHtml(m.sizePercent)}</option>
              <option value="pixels"${sizeMode === "pixels" ? " selected" : ""}>${escapeHtml(m.sizePixels)}</option>
            </select>
          </label>
          <label data-width-field>${escapeHtml(m.widthValue)}<input data-width-value type="number" min="1" max="4000" step="1" value="${escapeAttribute(widthNumber)}"></label>
          <div class="wysime-field-wide wysime-image-presets" data-width-presets role="group" aria-label="${escapeAttribute(m.width)}">
            ${["25", "50", "75", "100"].map((value) => `<button type="button" class="wysime-chip" data-width-preset="${value}">${value} %</button>`).join("")}
          </div>
          <label class="wysime-field-wide">${escapeHtml(m.align)}
            <select data-align>
              ${alignOptions.map(([value, label]) => `<option value="${value}"${value === align ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}
            </select>
          </label>
          <label class="wysime-field-wide">${escapeHtml(m.link)}<input data-link type="text" placeholder="https://" value="${escapeAttribute(link)}"></label>
          <label class="wysime-field-wide">${escapeHtml(m.source)}<input data-src type="text" value="${escapeAttribute(src.startsWith("data:") ? "" : src)}" placeholder="${escapeAttribute(src.startsWith("data:") ? "data:image/…" : "https://")}"></label>
        </div>
      </div>`,
    validate(currentDialog) {
      if (readWidth(currentDialog) === null) return m.invalidWidth;
      const href = currentDialog.querySelector("[data-link]").value.trim();
      if (href && !isAllowedLinkUrl(href, sanitizeOptions)) return m.invalidLink;
      const newSrc = currentDialog.querySelector("[data-src]").value.trim();
      if (newSrc && !isAllowedImageUrl(newSrc, sanitizeOptions)) return m.invalidSource;
      return "";
    },
    onMount(currentDialog) {
      const mode = currentDialog.querySelector("[data-size-mode]");
      const value = currentDialog.querySelector("[data-width-value]");
      const preview = currentDialog.querySelector("[data-image-preview]");
      const naturalSize = currentDialog.querySelector("[data-natural-size]");
      const update = () => {
        const original = mode.value === "original";
        currentDialog.querySelector("[data-width-field]").classList.toggle("wysime-hidden", original);
        value.max = mode.value === "percent" ? "100" : "4000";
        if (!original && !value.value) value.value = mode.value === "percent" ? "60" : String(naturalWidth || 640);
      };
      mode.addEventListener("change", update);
      currentDialog.querySelectorAll("[data-width-preset]").forEach((button) => {
        button.addEventListener("click", () => {
          mode.value = "percent";
          value.value = button.dataset.widthPreset;
          update();
        });
      });
      preview?.addEventListener("load", () => {
        if (!naturalSize.textContent && preview.naturalWidth) {
          naturalSize.textContent = m.naturalSize(preview.naturalWidth, preview.naturalHeight);
        }
      });
      update();
    }
  });
  if (!dialog) return null;
  const newSrc = dialog.querySelector("[data-src]").value.trim();
  return {
    alt: dialog.querySelector("[data-alt]").value.trim() || m.defaultAlt,
    title: dialog.querySelector("[data-title]").value.trim(),
    width: readWidth(dialog) || "",
    align: normalizeImageAlign(dialog.querySelector("[data-align]").value) || "left",
    href: dialog.querySelector("[data-link]").value.trim(),
    src: newSrc || src
  };
}

/**
 * Asks for a video URL (no upload). Resolves to `{ source }`, the content of a ```video block,
 * where the URL is normalized to the provider's canonical address.
 */
export async function openVideoDialog(initialSource = "", { locale = "fr", providers = VIDEO_PROVIDERS, mode = "insert" } = {}) {
  const messages = getMessages(locale);
  const m = messages.video;
  const allowed = (Array.isArray(providers) ? providers : VIDEO_PROVIDERS).filter((provider) => VIDEO_PROVIDERS.includes(provider));
  const providerList = allowed.map((provider) => (provider === "file" ? m.file : VIDEO_PROVIDER_LABELS[provider])).join(", ");
  const initial = parseVideoSource(initialSource);
  const editing = mode === "edit";
  const describe = (video) => {
    if (!video) return "";
    const label = video.provider === "file" ? m.file : VIDEO_PROVIDER_LABELS[video.provider];
    const detail = [video.provider === "file" ? "" : video.id, video.start ? m.start(video.start) : ""].filter(Boolean).join(" · ");
    return m.detected(label, detail);
  };

  const dialog = await openDialog({
    title: editing ? m.editTitle : m.title,
    confirmLabel: editing ? messages.common.apply : messages.common.insert,
    cancelLabel: messages.common.cancel,
    className: "wysime-video-dialog",
    locale,
    body: `
      <div class="wysime-form-grid">
        <label class="wysime-field-wide">${escapeHtml(m.url)}
          <input data-video-url type="url" inputmode="url" maxlength="2048" placeholder="https://www.youtube.com/watch?v=…" value="${escapeAttribute(initial.url)}">
          <small class="wysime-field-help">${escapeHtml(m.urlHelp)}</small>
        </label>
        <p class="wysime-field-wide wysime-video-detected" data-video-detected aria-live="polite"></p>
        <label class="wysime-field-wide">${escapeHtml(m.titleField)}<input data-video-title type="text" maxlength="200" value="${escapeAttribute(initial.title)}"></label>
      </div>`,
    validate(currentDialog) {
      const url = currentDialog.querySelector("[data-video-url]").value.trim();
      return resolveVideoUrl(url, { providers: allowed }) ? "" : m.invalid(providerList);
    },
    onMount(currentDialog) {
      const input = currentDialog.querySelector("[data-video-url]");
      const output = currentDialog.querySelector("[data-video-detected]");
      const update = () => {
        const value = input.value.trim();
        const video = value ? resolveVideoUrl(value, { providers: allowed }) : null;
        output.textContent = value ? (describe(video) || m.invalid(providerList)) : "";
        output.classList.toggle("is-valid", Boolean(video));
      };
      input.addEventListener("input", update);
      update();
      input.focus();
    }
  });
  if (!dialog) return null;
  const video = resolveVideoUrl(dialog.querySelector("[data-video-url]").value.trim(), { providers: allowed });
  if (!video) return null;
  return { source: buildVideoSource({ url: video.watchUrl, title: dialog.querySelector("[data-video-title]").value }) };
}

export async function openEquationDialog(selection = "", { locale = "fr", visualRuntime = {}, display = true, mode = "insert" } = {}) {
  const messages = getMessages(locale);
  let mathKeyboard = null;
  let previousKeyboardContainer = null;
  const keyboardCleanup = [];
  const dialog = await openDialog({
    title: mode === "edit" ? messages.equation.editTitle : messages.equation.title,
    confirmLabel: mode === "edit" ? messages.common.apply : messages.common.insert,
    cancelLabel: messages.common.cancel,
    className: "wysime-equation-dialog",
    locale,
    body: `
      <div class="wysime-form-grid">
        <label class="wysime-field-wide">${escapeHtml(messages.equation.expression)}
          <div class="wysime-math-field-wrap" data-math-field-wrap>
            <textarea data-latex-fallback rows="3" spellcheck="false">${escapeHtml(selection || "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}")}</textarea>
          </div>
        </label>
        <label class="wysime-check wysime-field-wide"><input data-display-mode type="checkbox"${display !== false ? " checked" : ""}> ${escapeHtml(messages.equation.displayMode)}</label>
        <p class="wysime-dialog-help wysime-field-wide">${escapeHtml(messages.equation.help)}</p>
      </div>`,
    async onMount(currentDialog) {
      try {
        const { ensureMathLiveModule } = await import("./visuals.js");
        const mathliveModule = await ensureMathLiveModule(visualRuntime);
        const wrap = currentDialog.querySelector("[data-math-field-wrap]");
        const fallback = currentDialog.querySelector("[data-latex-fallback]");
        if (!wrap || !fallback || !customElements.get("math-field")) return;

        const keyboardHost = document.createElement("div");
        keyboardHost.className = "wysime-math-keyboard-host";
        keyboardHost.dataset.mathKeyboardHost = "";
        keyboardHost.setAttribute("aria-hidden", "true");
        const keyboardMount = document.createElement("div");
        keyboardMount.className = "wysime-math-keyboard-mount";
        keyboardMount.dataset.mathKeyboardMount = "";
        keyboardHost.appendChild(keyboardMount);
        currentDialog.appendChild(keyboardHost);
        const field = document.createElement("math-field");
        field.className = "wysime-math-field";
        field.value = fallback.value;
        field.setAttribute("aria-label", messages.equation.expression);
        field.dataset.mathField = "";
        wrap.replaceChildren(field, fallback);
        fallback.hidden = true;

        mathKeyboard = mathliveModule?.mathVirtualKeyboard || globalThis.mathVirtualKeyboard || null;
        if (mathKeyboard && keyboardHost) {
          try { previousKeyboardContainer = mathKeyboard.container || document.body; } catch { previousKeyboardContainer = document.body; }
          mathKeyboard.container = keyboardMount;
          field.mathVirtualKeyboardPolicy = "manual";

          const getKeyboardHeight = (event) => {
            const rect = event?.detail?.boundingRect || mathKeyboard?.boundingRect;
            const height = Number(rect?.height || 0);
            return Number.isFinite(height) && height > 0 ? Math.ceil(height) : 0;
          };

          const setKeyboardState = (visible, height = 0) => {
            if (!currentDialog.isConnected) return;
            if (height > 0) currentDialog.style.setProperty("--wysime-math-keyboard-height", `${height}px`);
            currentDialog.classList.toggle("wysime-equation-dialog-with-keyboard", Boolean(visible));
            keyboardHost.classList.toggle("wysime-math-keyboard-visible", Boolean(visible));
            keyboardHost.setAttribute("aria-hidden", visible ? "false" : "true");
          };

          const onKeyboardToggle = (event) => {
            const visible = typeof event?.detail?.visible === "boolean"
              ? event.detail.visible
              : Boolean(mathKeyboard.visible);
            setKeyboardState(visible, getKeyboardHeight(event));
          };
          const onKeyboardGeometry = (event) => {
            const height = getKeyboardHeight(event);
            const visible = mathKeyboard.visible !== false && (height > 0 || currentDialog.classList.contains("wysime-equation-dialog-with-keyboard"));
            if (visible) setKeyboardState(true, height);
          };

          if (typeof mathKeyboard.addEventListener === "function") {
            mathKeyboard.addEventListener("before-virtual-keyboard-toggle", onKeyboardToggle);
            mathKeyboard.addEventListener("virtual-keyboard-toggle", onKeyboardToggle);
            mathKeyboard.addEventListener("geometrychange", onKeyboardGeometry);
            keyboardCleanup.push(() => mathKeyboard.removeEventListener?.("before-virtual-keyboard-toggle", onKeyboardToggle));
            keyboardCleanup.push(() => mathKeyboard.removeEventListener?.("virtual-keyboard-toggle", onKeyboardToggle));
            keyboardCleanup.push(() => mathKeyboard.removeEventListener?.("geometrychange", onKeyboardGeometry));
          }

          const showKeyboard = () => {
            setKeyboardState(true, getKeyboardHeight());
            try {
              if (typeof mathKeyboard.show === "function") mathKeyboard.show();
              else mathKeyboard.visible = true;
            } catch {}
            queueMicrotask(() => {
              const height = getKeyboardHeight();
              if (height > 0 || mathKeyboard.visible === true) setKeyboardState(true, height);
            });
          };
          field.addEventListener("focusin", showKeyboard);
          keyboardCleanup.push(() => field.removeEventListener("focusin", showKeyboard));
          queueMicrotask(() => {
            try { field.focus(); } catch {}
            showKeyboard();
          });
        }
      } catch {
        // The LaTeX textarea remains usable when the optional runtime cannot load.
      }
    },
    onClose(currentDialog) {
      while (keyboardCleanup.length) {
        try { keyboardCleanup.pop()?.(); } catch {}
      }
      currentDialog.classList.remove("wysime-equation-dialog-with-keyboard");
      currentDialog.style.removeProperty("--wysime-math-keyboard-height");
      if (!mathKeyboard) return;
      try { mathKeyboard.hide?.(); } catch {}
      try { mathKeyboard.container = previousKeyboardContainer?.isConnected ? previousKeyboardContainer : document.body; } catch {}
    }
  });
  if (!dialog) return null;
  const field = dialog.querySelector("math-field[data-math-field]");
  const fallback = dialog.querySelector("[data-latex-fallback]");
  const latex = String(field?.value || fallback?.value || "").trim();
  return { latex, display: dialog.querySelector("[data-display-mode]")?.checked !== false };
}

const MERMAID_TYPES = ["flowchart", "sequenceDiagram", "classDiagram", "stateDiagram-v2", "erDiagram", "gantt"];

export async function openVisualDialog({ locale = "fr", visualRuntime = {}, initial = null, mode = "insert" } = {}) {
  const messages = getMessages(locale);
  const editing = mode === "edit" && initial?.source !== undefined;
  const initialKind = initial?.kind === "mermaid" ? "mermaid" : "chart";
  const chartInitial = editing && initialKind === "chart" ? splitChartSource(initial.source) : null;
  const mermaidInitial = editing && initialKind === "mermaid" ? String(initial.source || "") : null;
  const mermaidType = mermaidInitial
    ? MERMAID_TYPES.find((type) => mermaidInitial.trim().startsWith(type)) || (/^graph\b/.test(mermaidInitial.trim()) ? "flowchart" : "")
    : "flowchart";
  const dialog = await openDialog({
    title: editing ? messages.visual.editTitle : messages.visual.title,
    confirmLabel: editing ? messages.common.apply : messages.common.insert,
    cancelLabel: messages.common.cancel,
    className: "wysime-visual-dialog",
    locale,
    body: `
      <div class="wysime-form-grid">
        <label>${escapeHtml(messages.visual.kind)}
          <select data-visual-kind>
            <option value="chart"${initialKind === "chart" ? " selected" : ""}>${escapeHtml(messages.visual.chart)}</option>
            <option value="mermaid"${initialKind === "mermaid" ? " selected" : ""}>${escapeHtml(messages.visual.diagram)}</option>
          </select>
        </label>
        <div class="wysime-field-wide" data-chart-fields>
          <div class="wysime-form-grid">
            <label>${escapeHtml(messages.visual.chartType)}
              <select data-chart-type>
                ${["bar", "line", "area", "pie", "scatter"].map((type) => `<option value="${type}"${chartInitial?.type === type ? " selected" : ""}>${escapeHtml(messages.visual[type])}</option>`).join("")}
              </select>
            </label>
            <label>${escapeHtml(messages.visual.unit)}<input data-chart-unit type="text" placeholder="€" value="${escapeAttribute(chartInitial?.unit || "")}"></label>
            <label class="wysime-field-wide">${escapeHtml(messages.visual.chartTitle)}<input data-chart-title type="text" placeholder="${escapeAttribute(messages.visual.chartTitlePlaceholder)}" value="${escapeAttribute(chartInitial?.title || "")}"></label>
            <label class="wysime-field-wide">${escapeHtml(messages.visual.data)}
              <textarea data-chart-data rows="7" spellcheck="false" placeholder="Janvier: 12000\nFévrier: 15500\nMars: 18200">${chartInitial ? escapeHtml(chartInitial.data) : "Janvier: 12000\nFévrier: 15500\nMars: 18200"}</textarea>
            </label>
          </div>
        </div>
        <div class="wysime-field-wide wysime-hidden" data-mermaid-fields>
          <label>${escapeHtml(messages.visual.diagramType)}
            <select data-diagram-type>
              ${mermaidType ? "" : '<option value="" selected>—</option>'}
              ${[["flowchart", "Flowchart"], ["sequenceDiagram", "Sequence diagram"], ["classDiagram", "Class diagram"], ["stateDiagram-v2", "State diagram"], ["erDiagram", "ER diagram"], ["gantt", "Gantt"]]
                .map(([value, label]) => `<option value="${value}"${value === mermaidType ? " selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
          <label>${escapeHtml(messages.visual.definition)}
            <textarea data-mermaid-source rows="10" spellcheck="false">${mermaidInitial !== null ? escapeHtml(mermaidInitial) : "flowchart LR\n  A[Début] --> B[Étape]\n  B --> C[Fin]"}</textarea>
          </label>
        </div>
        <div class="wysime-field-wide wysime-visual-dialog-preview" data-visual-preview aria-live="polite"></div>
        <p class="wysime-dialog-help wysime-field-wide">${escapeHtml(messages.visual.help)}</p>
      </div>`,
    async onMount(currentDialog) {
      const kind = currentDialog.querySelector("[data-visual-kind]");
      const chartFields = currentDialog.querySelector("[data-chart-fields]");
      const mermaidFields = currentDialog.querySelector("[data-mermaid-fields]");
      const source = currentDialog.querySelector("[data-mermaid-source]");
      const diagramType = currentDialog.querySelector("[data-diagram-type]");
      const preview = currentDialog.querySelector("[data-visual-preview]");
      let visualHelpers = null;
      try { visualHelpers = await import("./visuals.js"); } catch {}
      const chartSource = () => {
        const type = currentDialog.querySelector("[data-chart-type]").value;
        const title = currentDialog.querySelector("[data-chart-title]").value.trim();
        const unit = currentDialog.querySelector("[data-chart-unit]").value.trim();
        const data = currentDialog.querySelector("[data-chart-data]").value.trim();
        return [title ? type + ' "' + title.replace(/"/g, "'") + '"' : type, unit ? "unit: " + unit : "", data].filter(Boolean).join("\n");
      };
      let previewTimer = null;
      const renderPreview = () => {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(async () => {
          if (!preview || !visualHelpers) return;
          const visualKind = kind.value === "chart" ? "chart" : "mermaid";
          const visualSource = visualKind === "chart" ? chartSource() : source.value.trim();
          preview.innerHTML = visualHelpers.createVisualPlaceholder(visualKind, visualSource);
          await visualHelpers.hydrateVisuals(preview, { charts: true, diagrams: true, equations: false, visualRuntime, editControls: false });
        }, 120);
      };
      const update = () => {
        const isChart = kind.value === "chart";
        chartFields.classList.toggle("wysime-hidden", !isChart);
        mermaidFields.classList.toggle("wysime-hidden", isChart);
        renderPreview();
      };
      kind.addEventListener("change", update);
      currentDialog.querySelectorAll("[data-chart-type],[data-chart-title],[data-chart-unit],[data-chart-data],[data-mermaid-source]").forEach((field) => {
        field.addEventListener("input", renderPreview);
        field.addEventListener("change", renderPreview);
      });
      diagramType.addEventListener("change", () => {
        if (!diagramType.value) return;
        const templates = {
          flowchart: "flowchart LR\n  A[Début] --> B[Étape]\n  B --> C[Fin]",
          sequenceDiagram: "sequenceDiagram\n  Alice->>Bob: Bonjour\n  Bob-->>Alice: Réponse",
          classDiagram: "classDiagram\n  class Projet\n  Projet : +String nom",
          "stateDiagram-v2": "stateDiagram-v2\n  [*] --> Brouillon\n  Brouillon --> Publié",
          erDiagram: "erDiagram\n  CLIENT ||--o{ COMMANDE : passe",
          gantt: "gantt\n  title Planning\n  dateFormat YYYY-MM-DD\n  section Projet\n  Conception :2026-10-01, 5d"
        };
        source.value = templates[diagramType.value] || source.value;
        renderPreview();
      });
      update();
    }
  });
  if (!dialog) return null;
  const kind = dialog.querySelector("[data-visual-kind]").value;
  if (kind === "mermaid") return { kind, source: dialog.querySelector("[data-mermaid-source]").value.trim() };
  const type = dialog.querySelector("[data-chart-type]").value;
  const title = dialog.querySelector("[data-chart-title]").value.trim();
  const unit = dialog.querySelector("[data-chart-unit]").value.trim();
  const data = dialog.querySelector("[data-chart-data]").value.trim();
  const first = title ? `${type} "${title.replace(/"/g, "'")}"` : type;
  return { kind, source: [first, unit ? `unit: ${unit}` : "", data].filter(Boolean).join("\n") };
}
