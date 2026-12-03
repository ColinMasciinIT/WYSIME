/**
 * WYSIME - What You See Is Markdown Editor
 * Copyright (c) 2026 Colin Timaxian
 * SPDX-License-Identifier: MIT
 */
const icon = (path, viewBox = "0 0 18 18") => `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${path}</svg>`;

export const icons = {
  chevron: icon('<path d="m4 7 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  image: icon('<rect x="2" y="3" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6" cy="7" r="1.4" fill="currentColor"/><path d="m3.5 13 3.4-3.4 2.3 2.1 2.2-2.3 3.1 3.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
  table: icon('<rect x="2" y="3" width="14" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 7h14M2 11h14M7 3v12M12 3v12" fill="none" stroke="currentColor" stroke-width="1.2"/>'),
  link: icon('<path d="M7.2 11.2 5.6 12.8a3 3 0 0 1-4.2-4.2L4 6a3 3 0 0 1 4.2 0M10.8 6.8l1.6-1.6a3 3 0 1 1 4.2 4.2L14 12a3 3 0 0 1-4.2 0M6.5 9h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
  align: icon('<path d="M3 4h12M5 7h8M3 10h12M6 13h6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
  code: icon('<path d="m6.5 5-4 4 4 4M11.5 5l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
  markdown: icon('<rect x="2.5" y="4" width="13" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4.7 11V7l2.1 2 2.1-2v4M11 8.5h3M12.5 7v3" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>'),
  callout: icon('<path d="M4 3h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M9 6v3M9 11h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  steps: icon('<circle cx="4" cy="5" r="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="4" cy="13" r="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7 5h8M7 13h8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
  quote: icon('<path d="M4 5h4v4H5.5A3.5 3.5 0 0 1 4 12M11 5h4v4h-2.5a3.5 3.5 0 0 1-1.5 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
  equation: icon('<path d="M14.8 3H6.2L3 9l3.2 6h8.6M7 6.2h5M7 11.8h5" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>'),
  visual: icon('<path d="M3 14V9h3v5M7.5 14V5h3v9M12 14V7.5h3V14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M2 15.2h14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
  // v0.2.6
  textColor: icon('<path d="m5 12 4-9 4 9M6.4 9h5.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><rect class="wysime-icon-color-bar" x="2.5" y="13.8" width="13" height="2.6" rx="0.8" fill="var(--wysime-current-text-color, #d92d20)"/>'),
  highlight: icon('<path d="m6.2 10.6 5.9-6.9a1.3 1.3 0 0 1 1.9-.1l.5.5a1.3 1.3 0 0 1-.1 1.9l-6.9 5.9Z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="m6.2 10.6-1.3 2.6 1.3 1.3 2.6-1.3" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><rect x="2.5" y="15" width="13" height="1.8" rx="0.6" fill="var(--wysime-current-highlight, #fde047)"/>'),
  tableColor: icon('<rect x="2" y="3" width="10" height="9" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2 6.5h10M5.5 3v9" stroke="currentColor" stroke-width="1.1"/><rect x="5.5" y="6.5" width="6.5" height="5.5" fill="currentColor" opacity=".28"/><path d="M14.6 9.6s1.4 1.7 1.4 2.6a1.4 1.4 0 0 1-2.8 0c0-.9 1.4-2.6 1.4-2.6Z" fill="currentColor"/><rect x="2" y="14.4" width="14" height="2.2" rx="0.7" fill="var(--wysime-current-table-color, #bfdbfe)"/>'),
  wysiwyg: icon('<rect x="2.5" y="2.5" width="13" height="13" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 6h3.4M5 8.6h2.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><path d="M10.2 5.3h3v3.2h-3z" fill="currentColor" opacity=".35"/><path d="M5 11.3h8M5 13.4h5.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'),
  pencil: icon('<path d="M4 12.7 3.3 15l2.3-.7 7.7-7.7-1.6-1.6L4 12.7Z" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="m10.7 6 1.6-1.6a1.2 1.2 0 0 1 1.7 0l.6.6a1.2 1.2 0 0 1 0 1.7L13 8.3" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>'),
  video: icon('<rect x="2" y="3.5" width="14" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.35"/><path d="M7.4 6.6v4.8L11.6 9 7.4 6.6Z" fill="currentColor"/>'),
  trash: icon('<path d="M3.5 5h11M7 5V3.6h4V5M5 5l.7 9.4a1.2 1.2 0 0 0 1.2 1.1h4.2a1.2 1.2 0 0 0 1.2-1.1L13 5M7.6 7.6v5M10.4 7.6v5" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>')
};
