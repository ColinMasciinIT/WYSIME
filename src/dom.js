/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
const BLOCK_TAGS = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "LI", "PRE"]);
const INLINE_FORMAT_TAGS = new Set(["STRONG", "B", "EM", "I", "U", "DEL", "S", "STRIKE", "SUB", "SUP", "CODE", "MARK"]);
export const BLOCK_STYLE_TAGS = Object.freeze(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);

function isColorSpan(node) {
  return node?.tagName === "SPAN" && Boolean(node.style?.color || node.style?.backgroundColor);
}

function isInlineFormatting(node) {
  return INLINE_FORMAT_TAGS.has(node?.tagName) || isColorSpan(node);
}

export function captureRange(editor) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return editor.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}

export function restoreRange(editor, range) {
  editor.focus();
  if (!range) return false;
  try {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  } catch {
    return false;
  }
}

export function setSelection(range) {
  if (!range) return;
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

export function rangeAfter(node) {
  const range = document.createRange();
  range.setStartAfter(node);
  range.collapse(true);
  return range;
}

export function rangeInside(node, collapseToEnd = false) {
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(collapseToEnd);
  return range;
}

export function closestBlock(node, editor) {
  let current = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  while (current && current !== editor) {
    if (BLOCK_TAGS.has(current.tagName)) return current;
    current = current.parentElement;
  }
  return null;
}

export function selectedBlocks(editor, range, allowed = BLOCK_TAGS) {
  if (!range) return [];
  const blocks = [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!allowed.has(node.tagName)) continue;
    try {
      if (range.intersectsNode(node)) blocks.push(node);
    } catch {
      // Ignore disconnected nodes.
    }
  }
  if (!blocks.length) {
    const block = closestBlock(range.startContainer, editor);
    if (block && allowed.has(block.tagName)) blocks.push(block);
  }
  return blocks.filter((node) => !blocks.some((other) => other !== node && other.contains(node) && allowed.has(other.tagName)));
}

function templateNodes(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template;
}

export function insertHtmlAtRange(editor, html, range) {
  let active = range?.cloneRange?.() || captureRange(editor);
  if (!restoreRange(editor, active)) {
    active = document.createRange();
    active.selectNodeContents(editor);
    active.collapse(false);
    restoreRange(editor, active);
  }

  const template = templateNodes(html);
  const topElements = Array.from(template.content.childNodes).filter((node) => node.nodeType === Node.ELEMENT_NODE);
  const containsBlock = topElements.some((node) => ["TABLE", "PRE", "UL", "OL", "BLOCKQUOTE", "ASIDE"].includes(node.tagName));

  if (containsBlock) {
    const startBlock = closestBlock(active.startContainer, editor);
    const endBlock = closestBlock(active.endContainer, editor);
    const splittable = startBlock && startBlock === endBlock
      && startBlock.parentElement === editor
      && ["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"].includes(startBlock.tagName);

    if (splittable) {
      const beforeRange = active.cloneRange();
      beforeRange.setStart(startBlock, 0);
      beforeRange.setEnd(active.startContainer, active.startOffset);
      const before = beforeRange.cloneContents();

      const afterRange = active.cloneRange();
      afterRange.setStart(active.endContainer, active.endOffset);
      afterRange.setEnd(startBlock, startBlock.childNodes.length);
      const after = afterRange.cloneContents();

      const beforeBlock = startBlock.cloneNode(false);
      beforeBlock.appendChild(before);
      const afterBlock = startBlock.cloneNode(false);
      afterBlock.appendChild(after);
      const hasBefore = Boolean((beforeBlock.textContent || "").trim() || beforeBlock.querySelector("img,br"));
      const hasAfter = Boolean((afterBlock.textContent || "").trim() || afterBlock.querySelector("img,br"));

      const fragment = document.createDocumentFragment();
      if (hasBefore) fragment.appendChild(beforeBlock);
      const insertedFragment = template.content.cloneNode(true);
      const insertedNodes = Array.from(insertedFragment.childNodes);
      fragment.appendChild(insertedFragment);
      if (hasAfter) fragment.appendChild(afterBlock);
      startBlock.replaceWith(fragment);

      let nextRange;
      if (hasAfter) {
        nextRange = rangeInside(afterBlock);
      } else {
        const last = insertedNodes.at(-1) || beforeBlock;
        nextRange = rangeAfter(last);
      }
      setSelection(nextRange);
      return nextRange.cloneRange();
    }
  }

  active.deleteContents();
  const fragment = active.createContextualFragment(html);
  const last = fragment.lastChild;
  active.insertNode(fragment);
  const nextRange = last ? rangeAfter(last) : active.cloneRange();
  setSelection(nextRange);
  return nextRange.cloneRange();
}

function selectPlaceholder(node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  setSelection(range);
  return range.cloneRange();
}

const INLINE_TAG_GROUPS = Object.freeze({
  strong: new Set(["STRONG", "B"]),
  em: new Set(["EM", "I"]),
  u: new Set(["U"]),
  del: new Set(["DEL", "S", "STRIKE"]),
  sub: new Set(["SUB"]),
  sup: new Set(["SUP"]),
  code: new Set(["CODE"])
});

function inlineTagGroup(tagName) {
  const tag = String(tagName || "").toLowerCase();
  return INLINE_TAG_GROUPS[tag] || new Set([tag.toUpperCase()]);
}

function toMatcher(tagNamesOrMatcher) {
  if (typeof tagNamesOrMatcher === "function") return tagNamesOrMatcher;
  return (node) => tagNamesOrMatcher.has(node?.tagName);
}

function commonInlineAncestor(editor, range, tagNames) {
  const matches = toMatcher(tagNames);
  const endNode = range.endContainer;
  let node = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer
    : range.startContainer.parentElement;
  let match = null;

  while (node && node !== editor) {
    if (matches(node) && (node === endNode || node.contains(endNode))) match = node;
    node = node.parentElement;
  }

  return match;
}

function unwrapMatchingTags(root, tagNames) {
  const matches = toMatcher(tagNames);
  const found = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    if (matches(walker.currentNode)) found.push(walker.currentNode);
  }
  found.reverse().forEach(unwrap);
}

function fragmentHasContent(fragment) {
  return fragment.childNodes.length > 0;
}

function removeInlineFromRange(editor, range, wrapper, tagNames) {
  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(wrapper);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const before = beforeRange.cloneContents();

  const selected = range.cloneContents();
  unwrapMatchingTags(selected, tagNames);
  const selectedNodes = Array.from(selected.childNodes);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(wrapper);
  afterRange.setStart(range.endContainer, range.endOffset);
  const after = afterRange.cloneContents();

  const replacement = document.createDocumentFragment();
  if (fragmentHasContent(before)) {
    const beforeWrapper = wrapper.cloneNode(false);
    beforeWrapper.appendChild(before);
    replacement.appendChild(beforeWrapper);
  }

  replacement.appendChild(selected);

  if (fragmentHasContent(after)) {
    const afterWrapper = wrapper.cloneNode(false);
    afterWrapper.appendChild(after);
    replacement.appendChild(afterWrapper);
  }

  wrapper.replaceWith(replacement);

  const first = selectedNodes[0];
  const last = selectedNodes.at(-1);
  if (!first || !last || !editor.contains(first) || !editor.contains(last)) return null;

  const result = document.createRange();
  result.setStartBefore(first);
  result.setEndAfter(last);
  setSelection(result);
  return result.cloneRange();
}

export function wrapInline(editor, range, tagName, placeholder = "texte") {
  const tag = tagName.toLowerCase();
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  restoreRange(editor, active);

  const wrapper = document.createElement(tag);
  if (active.collapsed) {
    wrapper.textContent = placeholder;
    active.insertNode(wrapper);
    return selectPlaceholder(wrapper);
  }

  try {
    active.surroundContents(wrapper);
  } catch {
    wrapper.appendChild(active.extractContents());
    active.insertNode(wrapper);
  }
  return selectPlaceholder(wrapper);
}

export function toggleInline(editor, range, tagName, placeholder = "texte") {
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;

  const tagNames = inlineTagGroup(tagName);
  if (!active.collapsed) {
    const wrapper = commonInlineAncestor(editor, active, tagNames);
    if (wrapper) {
      const result = removeInlineFromRange(editor, active, wrapper, tagNames);
      if (result) return result;
    }
  }

  return wrapInline(editor, active, tagName, placeholder);
}

function unwrap(element) {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  element.remove();
}

/**
 * When a selection covers the whole text of inline wrappers (e.g. `<mark><span>word</span></mark>`
 * with only "word" selected), widen it so the wrappers themselves are part of the range.
 */
export function expandToWholeInlines(editor, range) {
  if (!range || range.collapsed) return range;
  const expanded = range.cloneRange();
  const selectedText = expanded.toString();
  let candidate = expanded.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? expanded.commonAncestorContainer
    : expanded.commonAncestorContainer.parentElement;
  while (candidate && candidate !== editor && editor.contains(candidate)
    && !BLOCK_TAGS.has(candidate.tagName) && !["TD", "TH", "UL", "OL", "TABLE", "ASIDE"].includes(candidate.tagName)
    && candidate.getAttribute?.("contenteditable") !== "false"
    && candidate.textContent === selectedText) {
    expanded.setStartBefore(candidate);
    expanded.setEndAfter(candidate);
    candidate = candidate.parentElement;
  }
  return expanded;
}

export function removeFormatting(editor, range) {
  let active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  active = expandToWholeInlines(editor, active);
  restoreRange(editor, active);

  if (active.collapsed) {
    let node = active.startContainer.nodeType === Node.ELEMENT_NODE ? active.startContainer : active.startContainer.parentElement;
    while (node && node !== editor && !isInlineFormatting(node)) node = node.parentElement;
    if (node && node !== editor) {
      const next = rangeAfter(node);
      unwrap(node);
      setSelection(next);
      return next;
    }
    return active;
  }

  const fragment = active.extractContents();
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_ELEMENT);
  const formats = [];
  while (walker.nextNode()) {
    if (isInlineFormatting(walker.currentNode)) formats.push(walker.currentNode);
  }
  formats.reverse().forEach(unwrap);
  const first = fragment.firstChild;
  const last = fragment.lastChild;
  active.insertNode(fragment);
  if (first && last) {
    const result = document.createRange();
    result.setStartBefore(first);
    result.setEndAfter(last);
    setSelection(result);
    return result.cloneRange();
  }
  return active;
}

// Keep code text out of script/style and other raw-text elements, even if a caller
// passes an unexpected tag. Literal names also make the allowlist visible to CodeQL.
function createBlockElement(tagName) {
  switch (tagName) {
    case "H1": return document.createElement("h1");
    case "H2": return document.createElement("h2");
    case "H3": return document.createElement("h3");
    case "H4": return document.createElement("h4");
    case "H5": return document.createElement("h5");
    case "H6": return document.createElement("h6");
    case "BLOCKQUOTE": return document.createElement("blockquote");
    case "PRE": return document.createElement("pre");
    default: return document.createElement("p");
  }
}

function replaceTag(element, tagName) {
  const replacement = createBlockElement(tagName);
  for (const attr of Array.from(element.attributes)) replacement.setAttribute(attr.name, attr.value);
  while (element.firstChild) replacement.appendChild(element.firstChild);
  element.replaceWith(replacement);
  return replacement;
}

function blockToPre(block) {
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.textContent = (block.innerText ?? block.textContent ?? "").replace(/\n+$/g, "");
  pre.appendChild(code);
  block.replaceWith(pre);
  return pre;
}

function preToBlocks(pre, tagName) {
  const lines = (pre.textContent || "").replace(/\n+$/g, "").split("\n");
  const blocks = (lines.length ? lines : [""]).map((line) => {
    const block = createBlockElement(tagName);
    if (line) block.textContent = line;
    else block.appendChild(document.createElement("br"));
    return block;
  });
  pre.replaceWith(...blocks);
  return blocks.at(-1);
}

export function setBlockType(editor, range, tagName) {
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  const tag = String(tagName || "P").toUpperCase();
  if (!BLOCK_STYLE_TAGS.includes(tag)) return active;
  const allowed = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE"]);
  const blocks = selectedBlocks(editor, active, allowed);
  const replacements = blocks.map((block) => {
    if (block.tagName === tag) return block;
    if (tag === "PRE") return blockToPre(block);
    if (block.tagName === "PRE") return preToBlocks(block, tag);
    return replaceTag(block, tag);
  });
  const target = replacements.at(-1);
  if (target) {
    const result = rangeInside(target.tagName === "PRE" ? (target.querySelector("code") || target) : target, true);
    setSelection(result);
    return result.cloneRange();
  }
  return active;
}

/** Returns the block style (P, H1…H6, BLOCKQUOTE, PRE) at the start of the range, or "". */
export function currentBlockType(editor, range) {
  if (!range) return "";
  let node = range.startContainer?.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer?.parentElement;
  while (node && node !== editor) {
    if (node.tagName === "PRE") return "PRE";
    if (["H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"].includes(node.tagName)) return node.tagName;
    if (["P", "DIV", "LI"].includes(node.tagName)) {
      const quote = node.closest?.("blockquote");
      return quote && editor.contains(quote) ? "BLOCKQUOTE" : "P";
    }
    node = node.parentElement;
  }
  return "P";
}

/** True when the start of the range sits inside the given inline format (strong, em, u…). */
export function isInlineActive(editor, range, tagName) {
  if (!range) return false;
  const tagNames = inlineTagGroup(tagName);
  let node = range.startContainer?.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer?.parentElement;
  while (node && node !== editor) {
    if (tagNames.has(node.tagName)) return true;
    node = node.parentElement;
  }
  return false;
}

function colorMatcher(kind) {
  if (kind === "highlight") {
    return (node) => node?.tagName === "MARK" || (node?.tagName === "SPAN" && Boolean(node.style?.backgroundColor) && !node.style?.color);
  }
  return (node) => node?.tagName === "SPAN" && Boolean(node.style?.color);
}

function createColorWrapper(kind, color) {
  if (kind === "highlight") {
    const mark = document.createElement("mark");
    mark.style.backgroundColor = color;
    return mark;
  }
  const span = document.createElement("span");
  span.style.color = color;
  return span;
}

function applyColorInBlock(editor, range, kind, color) {
  const matcher = colorMatcher(kind);
  let active = expandToWholeInlines(editor, range.cloneRange());
  const wrapper = commonInlineAncestor(editor, active, matcher);
  if (wrapper) {
    const split = removeInlineFromRange(editor, active, wrapper, matcher);
    if (split) active = split;
  }
  const fragment = active.extractContents();
  unwrapMatchingTags(fragment, matcher);
  if (!fragment.childNodes.length) return null;
  let first;
  let last;
  if (color) {
    const element = createColorWrapper(kind, color);
    element.appendChild(fragment);
    active.insertNode(element);
    first = element;
    last = element;
  } else {
    first = fragment.firstChild;
    last = fragment.lastChild;
    active.insertNode(fragment);
  }
  const result = document.createRange();
  result.setStartBefore(first);
  result.setEndAfter(last);
  return result;
}

/**
 * Applies (or removes with `color = null`) a text colour (`kind = "color"`) or a highlight
 * (`kind = "highlight"`) to the selection. Multi-block selections are handled block by block so
 * that no block element ever ends up inside an inline wrapper.
 */
export function applyInlineColor(editor, range, kind, color, placeholder = "texte") {
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  restoreRange(editor, active);

  if (active.collapsed) {
    if (!color) return active;
    const element = createColorWrapper(kind, color);
    element.textContent = placeholder;
    active.insertNode(element);
    return selectPlaceholder(element);
  }

  const leafBlocks = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "TD", "TH"]);
  const blocks = selectedBlocks(editor, active, leafBlocks)
    .filter((block) => !Array.from(block.children).some((child) => ["P", "DIV", "UL", "OL", "TABLE", "BLOCKQUOTE"].includes(child.tagName) && active.intersectsNode(child)));
  const startBlock = closestBlock(active.startContainer, editor);
  const endBlock = closestBlock(active.endContainer, editor);

  if (blocks.length <= 1 || startBlock === endBlock) {
    const result = applyColorInBlock(editor, active, kind, color);
    if (result) setSelection(result);
    return result?.cloneRange() || active;
  }

  const ranges = blocks.map((block) => {
    const blockRange = document.createRange();
    blockRange.selectNodeContents(block);
    if (block.contains(active.startContainer)) blockRange.setStart(active.startContainer, active.startOffset);
    if (block.contains(active.endContainer)) blockRange.setEnd(active.endContainer, active.endOffset);
    return blockRange;
  }).filter((blockRange) => !blockRange.collapsed && blockRange.toString().length);

  const results = ranges.reverse().map((blockRange) => applyColorInBlock(editor, blockRange, kind, color)).filter(Boolean);
  if (!results.length) return active;
  const combined = document.createRange();
  combined.setStart(results.at(-1).startContainer, results.at(-1).startOffset);
  combined.setEnd(results[0].endContainer, results[0].endOffset);
  setSelection(combined);
  return combined.cloneRange();
}

export function applyAlignment(editor, range, alignment) {
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  const blocks = selectedBlocks(editor, active);
  blocks.forEach((block) => {
    if (alignment === "left") block.style.removeProperty("text-align");
    else block.style.textAlign = alignment;
  });
  restoreRange(editor, active);
  return active;
}

function textLinesFromRange(range) {
  const text = range?.toString?.() || "";
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function insertList(editor, range, ordered = false, placeholder = "Élément") {
  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;

  const list = document.createElement(ordered ? "ol" : "ul");
  const lines = textLinesFromRange(active);
  const values = lines.length ? lines : [placeholder];
  values.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  });
  return insertHtmlAtRange(editor, list.outerHTML, active);
}

export function insertTask(editor, range, text = "Tâche") {
  const list = document.createElement("ul");
  list.className = "wysime-task-list";
  const li = document.createElement("li");
  li.className = "wysime-task";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  const span = document.createElement("span");
  span.textContent = text;
  li.append(checkbox, document.createTextNode(" "), span);
  list.appendChild(li);
  const paragraph = document.createElement("p");
  paragraph.appendChild(document.createElement("br"));

  const active = range?.cloneRange?.() || captureRange(editor);
  if (!active) return null;
  return insertHtmlAtRange(editor, `${list.outerHTML}${paragraph.outerHTML}`, active);
}
