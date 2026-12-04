/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 *
 * Video embeds. Security model:
 * - only allowlisted providers (YouTube, Dailymotion, Vimeo) and direct video files are accepted;
 * - the URL typed by the user is parsed, the video id is validated with a strict pattern and the
 *   player URL is rebuilt from that id: user input never reaches an iframe `src` as-is;
 * - iframes are created with DOM APIs at hydration time, never through the HTML sanitizer, and are
 *   sandboxed, lazy-loaded and limited to the permissions a player needs;
 * - Markdown only stores a fenced ```video block, which other renderers show as plain text.
 */
import { escapeAttribute, escapeHtml } from "./sanitize.js";

export const VIDEO_PROVIDERS = Object.freeze(["youtube", "dailymotion", "vimeo", "file"]);

export const VIDEO_PROVIDER_LABELS = Object.freeze({
  youtube: "YouTube",
  dailymotion: "Dailymotion",
  vimeo: "Vimeo",
  file: "Video"
});

const IFRAME_SANDBOX = "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox";
const IFRAME_ALLOW = "encrypted-media; picture-in-picture; fullscreen";
const renderedVideos = new WeakMap();

function encodeSource(value) {
  return encodeURIComponent(String(value ?? ""));
}

function decodeSource(value) {
  try {
    return decodeURIComponent(String(value ?? ""));
  } catch {
    return "";
  }
}

function parseUrl(value) {
  const text = String(value ?? "").trim();
  if (!text || /\s/.test(text) || text.length > 2048) return null;
  try {
    const url = new URL(text);
    return ["https:", "http:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** Converts `90`, `90s`, `1m30s` or `1h2m3s` into seconds (0 when absent or invalid). */
export function parseStartTime(value) {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return 0;
  if (/^\d{1,6}$/.test(text)) return Number(text);
  const match = text.match(/^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s)?$/);
  if (!match || !match[0]) return 0;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

function host(url) {
  return url.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
}

function resolveYouTube(url) {
  const name = host(url);
  const segments = url.pathname.split("/").filter(Boolean);
  let id = "";
  if (name === "youtu.be") id = segments[0] || "";
  else if (["youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(name)) {
    if (segments[0] === "watch") id = url.searchParams.get("v") || "";
    else if (["embed", "shorts", "live", "v"].includes(segments[0])) id = segments[1] || "";
  } else {
    return null;
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const start = parseStartTime(url.searchParams.get("t") || url.searchParams.get("start") || "");
  return {
    provider: "youtube",
    id,
    start,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ""}`
  };
}

function resolveDailymotion(url) {
  const name = host(url);
  const segments = url.pathname.split("/").filter(Boolean);
  let id = "";
  if (name === "dai.ly") id = segments[0] || "";
  else if (name === "dailymotion.com") {
    if (segments[0] === "video") id = segments[1] || "";
    else if (segments[0] === "embed" && segments[1] === "video") id = segments[2] || "";
  } else if (name === "geo.dailymotion.com" && segments[0] === "player.html") {
    id = url.searchParams.get("video") || "";
  } else {
    return null;
  }
  id = id.split("_")[0];
  if (!/^x[a-z0-9]{4,14}$/i.test(id)) return null;
  return {
    provider: "dailymotion",
    id,
    start: 0,
    embedUrl: `https://geo.dailymotion.com/player.html?video=${id}`,
    watchUrl: `https://www.dailymotion.com/video/${id}`
  };
}

function resolveVimeo(url) {
  const name = host(url);
  const segments = url.pathname.split("/").filter(Boolean);
  let id = "";
  let hash = "";
  if (name === "vimeo.com") {
    const index = segments.findIndex((segment) => /^\d{5,12}$/.test(segment));
    if (index < 0) return null;
    id = segments[index];
    hash = segments[index + 1] || "";
  } else if (name === "player.vimeo.com" && segments[0] === "video") {
    id = segments[1] || "";
    hash = url.searchParams.get("h") || "";
  } else {
    return null;
  }
  if (!/^\d{5,12}$/.test(id)) return null;
  if (hash && !/^[0-9a-f]{6,24}$/i.test(hash)) hash = "";
  const start = parseStartTime((url.hash.match(/t=([0-9hms]+)/i) || [])[1] || "");
  const query = `?dnt=1${hash ? `&h=${hash}` : ""}`;
  return {
    provider: "vimeo",
    id,
    start,
    embedUrl: `https://player.vimeo.com/video/${id}${query}${start ? `#t=${start}s` : ""}`,
    watchUrl: `https://vimeo.com/${id}${hash ? `/${hash}` : ""}${start ? `#t=${start}s` : ""}`
  };
}

function resolveFile(value) {
  const text = String(value ?? "").trim();
  const isRelative = /^\/(?!\/)[^\s\\\u0000-\u001f\u007f]*$/.test(text);
  const url = isRelative ? null : parseUrl(text);
  if (!isRelative && (!url || url.protocol !== "https:")) return null;
  const path = isRelative ? text.split(/[?#]/)[0] : url.pathname;
  if (!/\.(mp4|webm|ogv|ogg|m4v)$/i.test(path)) return null;
  const src = isRelative ? text : url.href;
  return { provider: "file", id: src, start: 0, embedUrl: src, watchUrl: src };
}

/**
 * Resolves a user URL into a safe player description, or returns null when the URL is not a
 * supported video. `providers` restricts the accepted providers (default: all).
 */
export function resolveVideoUrl(value, { providers = VIDEO_PROVIDERS } = {}) {
  const allowed = new Set(Array.isArray(providers) ? providers : VIDEO_PROVIDERS);
  const file = allowed.has("file") ? resolveFile(value) : null;
  if (file) return file;
  const url = parseUrl(value);
  if (!url) return null;
  for (const [provider, resolver] of [["youtube", resolveYouTube], ["dailymotion", resolveDailymotion], ["vimeo", resolveVimeo]]) {
    if (!allowed.has(provider)) continue;
    const result = resolver(url);
    if (result) return result;
  }
  return null;
}

/** Splits a ```video block: first non-empty line is the URL, `title:` sets an optional title. */
export function parseVideoSource(source) {
  const lines = String(source ?? "").replace(/\r\n/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean);
  let url = "";
  let title = "";
  lines.forEach((line) => {
    const titleMatch = line.match(/^title\s*:\s*(.*)$/i);
    if (titleMatch) title = titleMatch[1].slice(0, 200);
    else if (!url) url = line;
  });
  return { url, title };
}

export function buildVideoSource({ url = "", title = "" } = {}) {
  const cleanTitle = String(title || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  return `${String(url).trim()}${cleanTitle ? `\ntitle: ${cleanTitle}` : ""}`;
}

function fallbackHtml(source, options = {}) {
  const { url, title } = parseVideoSource(source);
  const video = resolveVideoUrl(url, { providers: options.videoProviders });
  if (!video) {
    return `<div class="wysime-video-fallback wysime-video-unsupported">${escapeHtml(title || url || "Video")}</div>`;
  }
  const label = title || `${VIDEO_PROVIDER_LABELS[video.provider]} – ${video.provider === "file" ? video.watchUrl : video.id}`;
  return `<div class="wysime-video-fallback"><a href="${escapeAttribute(video.watchUrl)}">▶ ${escapeHtml(label)}</a></div>`;
}

/** Non-editable placeholder; the player is created by hydrateVideos(). */
export function createVideoPlaceholder(source, options = {}) {
  return `<div class="wysime-visual wysime-video" data-wysime-kind="video" data-wysime-source="${escapeAttribute(encodeSource(source))}" contenteditable="false">${fallbackHtml(source, options)}</div>`;
}

// Only call with URLs already validated by the video resolvers.
// URI encoding is explicit at the DOM boundary. Preserve existing percent
// escapes and brackets (including IPv6 hosts and query parameter names).
function encodePlayerUrl(value) {
  try {
    return encodeURI(value).replace(/%25|%5B|%5D/g, (token) => ({
      "%25": "%", "%5B": "[", "%5D": "]"
    })[token]);
  } catch {
    return null;
  }
}

function fallbackNode(source, options = {}) {
  const { url, title } = parseVideoSource(source);
  const video = resolveVideoUrl(url, { providers: options.videoProviders });
  const fallback = document.createElement("div");
  fallback.className = "wysime-video-fallback";
  if (!video) {
    fallback.classList.add("wysime-video-unsupported");
    fallback.textContent = title || url || "Video";
  } else {
    const link = document.createElement("a");
    const href = encodePlayerUrl(video.watchUrl);
    if (href !== null) link.setAttribute("href", href);
    link.textContent = `▶ ${title || `${VIDEO_PROVIDER_LABELS[video.provider]} – ${video.provider === "file" ? video.watchUrl : video.id}`}`;
    fallback.appendChild(link);
  }
  return fallback;
}

/** Restores the static fallback of every video node (used by getHtml()). */
export function resetVideoNodes(root, options = {}) {
  root?.querySelectorAll?.('[data-wysime-kind="video"]').forEach((node) => {
    node.replaceChildren(fallbackNode(decodeSource(node.getAttribute("data-wysime-source")), options));
  });
}

function createPlayer(video, title) {
  const frame = document.createElement("div");
  frame.className = "wysime-video-frame";
  if (video.provider === "file") {
    const element = document.createElement("video");
    element.controls = true;
    element.preload = "metadata";
    element.playsInline = true;
    // Assign a validated URL via the DOM, not by interpolating markup.
    const source = resolveFile(video.embedUrl);
    if (!source) return frame;
    const src = encodePlayerUrl(source.embedUrl);
    if (src === null) return frame;
    element.setAttribute("src", src);
    element.setAttribute("aria-label", title || VIDEO_PROVIDER_LABELS.file);
    frame.appendChild(element);
    return frame;
  }
  const iframe = document.createElement("iframe");
  const url = new URL(video.embedUrl);
  if (url.protocol !== "https:" || !["www.youtube-nocookie.com", "geo.dailymotion.com", "player.vimeo.com"].includes(url.hostname)) return frame;
  iframe.setAttribute("src", url.href);
  iframe.title = title || `${VIDEO_PROVIDER_LABELS[video.provider]} video`;
  iframe.setAttribute("loading", "lazy");
  iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  iframe.setAttribute("sandbox", IFRAME_SANDBOX);
  iframe.setAttribute("allow", IFRAME_ALLOW);
  iframe.setAttribute("allowfullscreen", "");
  frame.appendChild(iframe);
  return frame;
}

/**
 * Replaces each video placeholder of `root` with its player. Already rendered players are kept, so
 * re-hydrating the editor does not restart a playing video.
 */
export function hydrateVideos(root, options = {}) {
  if (!root || options.videos === false) return;
  root.querySelectorAll('[data-wysime-kind="video"]').forEach((node) => {
    const source = decodeSource(node.getAttribute("data-wysime-source"));
    const { url, title } = parseVideoSource(source);
    const video = resolveVideoUrl(url, { providers: options.videoProviders });
    const key = video ? `${video.embedUrl}|${title}` : "";
    if (key && renderedVideos.get(node) === key && node.querySelector(".wysime-video-frame")) return;
    const edit = node.querySelector(":scope > [data-wysime-edit-visual]");
    if (video) {
      node.replaceChildren(createPlayer(video, title));
      if (title) {
        const caption = document.createElement("div");
        caption.className = "wysime-video-caption";
        caption.textContent = title;
        node.appendChild(caption);
      }
      renderedVideos.set(node, key);
    } else {
      node.replaceChildren(fallbackNode(source, options));
      renderedVideos.delete(node);
    }
    if (edit) node.appendChild(edit);
  });
}

export { encodeSource as encodeVideoSource, decodeSource as decodeVideoSource };
