/* Open a document, render it, and preserve scroll when appropriate. */

import { S, lessonsMode } from "./state.js";
import { entryForPath, overviewEntryForPath } from "./routing/entries.js";
import { api } from "./api.js";
import { hashForEntry, writeHash } from "./routing/hash.js";
import { actions } from "./actions.js";
import { exitFullscreenExcept, noteNavigation } from "./fullscreen.js";
import { articlePanel, graphPanel, scroller } from "./refs.js";
import { isLessonsPage } from "./lessons/routes.js";

const narrow = () => window.matchMedia("(max-width: 900px)").matches;

function settleView(entry, opts, top, pageTop) {
  if (opts.keepScroll) {
    scroller.style.scrollBehavior = "auto";
    scroller.scrollTop = top;
    if (pageTop != null) window.scrollTo({ top: pageTop, behavior: "instant" });
    requestAnimationFrame(() => { scroller.style.scrollBehavior = ""; });
  } else {
    scroller.scrollTop = 0;
    // Single column: the page scrolls, not the article pane. Opening an entry
    // from the rail, graph or list brings the visible panel into view.
    if (narrow()) {
      const topbar = document.querySelector(".topbar");
      const offset = (topbar?.offsetHeight || 54) + 10;
      const panel = graphPanel.hidden ? articlePanel : graphPanel;
      const y = Math.max(0, window.scrollY + panel.getBoundingClientRect().top - offset);
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.scrollTo({ top: y, behavior });
    }
  }
  if (!opts.silent) writeHash(entry);
}

let loadSeq = 0;

async function loadEntry(entry, opts = {}) {
  const seq = ++loadSeq;
  // A rail can point at a document outside the selected section. Follow the
  // document so the tab bar and rail heading stay in sync.
  if (entry?.tab && entry.tab !== S.tab) S.tab = entry.tab;
  if (!entry) {
    S.doc = null;
    S.mdError = null;
    noteNavigation();
    actions.showArticle();
    await actions.render();
    if (seq === loadSeq && !opts.silent) writeHash(null);
    return;
  }
  const top = scroller.scrollTop;
  const pageTop = opts.keepScroll && (lessonsMode() || entry.issue || entry.kind === "issues-overview") && narrow() ? window.scrollY : null;
  if (isLessonsPage(entry) || entry.kind === "issues-overview") {
    // Landing pages are tree views, not placeholder Markdown files.
    S.doc = entry;
  } else {
    let payload;
    try {
      payload = await api(`/api/doc?path=${encodeURIComponent(entry.path)}`);
    } catch {
      payload = { md: "Could not load this document. It may have moved or been deleted.", mtime: 0, error: true };
    }
    if (seq !== loadSeq) return;
    if (S.doc && S.doc.path === entry.path && S.doc.mtime === payload.mtime && opts.keepScroll && !opts.force) {
      // Same document, same bytes: keep the DOM and only refresh tree-derived refs.
      S.doc = { ...entry, md: S.doc.md, mtime: payload.mtime };
      return;
    }
    S.doc = { ...entry, md: payload.md, mtime: payload.mtime };
  }
  S.mdError = null;
  // Live refreshes keep the current view; navigation returns to the article.
  if (!opts.keepScroll) {
    noteNavigation();
    if (entry.kind === "issues-overview") exitFullscreenExcept("graph");
    else actions.showArticle();
  }
  await actions.render();
  if (seq === loadSeq) settleView(entry, opts, top, pageTop);
}

const open = (path, opts = {}) => {
  const entry = opts.tab === "overview" ? overviewEntryForPath(path) : entryForPath(path);
  if (!entry) return loadEntry(null, opts);
  if ((lessonsMode() || entry.issue) && !opts.silent) {
    const hash = hashForEntry(entry);
    if (location.hash !== hash) {
      location.hash = hash;
      return;
    }
  }
  return loadEntry(entry, opts);
};

export { loadEntry, open };
