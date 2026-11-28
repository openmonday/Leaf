/* Live status, toasts, SSE-driven refreshes, and scroll-preserving reloads. */

import { S, docsMode, lessonsMode } from "./state.js";
import { entryForPath, overviewEntryForPath } from "./routing/entries.js";
import { treeSignature } from "./tree-signature.js";
import { defaultEntry, hashForEntry, readHash } from "./routing/hash.js";
import { el } from "./dom.js";
import { actions } from "./actions.js";
import { live } from "./refs.js";

function setLive(state) {
  live.dataset.state = state;
  const target = lessonsMode() ? ".lessons" : S.tree?.mode === "docs" ? "docs" : ".context";
  live.title = state === "up"
    ? `Live: watching ${target}. Changes made by you or an agent appear here on their own.`
    : state === "stale"
      ? "Reconnecting to the local leaf server."
      : "Offline: the local leaf server is not reachable. Restart it with leaf <path>.";
  const label = live.querySelector("span");
  if (label) label.textContent = state === "up" ? "Live" : state === "stale" ? "Reconnecting" : "Offline";
}

let flashTimer = null;
function flashLive() {
  live.classList.remove("is-tick");
  void live.offsetWidth; // restart the animation
  live.classList.add("is-tick");
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => live.classList.remove("is-tick"), 1400);
}

let toastTimer = null;
function toast(text) {
  let node = document.querySelector(".toast");
  if (!node) {
    node = el("div", { class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(node);
  }
  node.textContent = text;
  node.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("is-on"), 3200);
}

let refreshTimer = null;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    const before = treeSignature(S.tree);
    if (!(await actions.refreshTree())) return;
    const changed = before !== treeSignature(S.tree);

    if (lessonsMode()) {
      const entry = readHash().entry;
      const sameView = S.doc?.kind === entry.kind && S.doc.path === entry.path
        && S.doc.topic?.slug === entry.topic?.slug;
      await actions.loadEntry(entry, {
        silent: location.hash === hashForEntry(entry),
        keepScroll: sameView,
        force: changed,
      });
      return;
    }

    if (S.doc?.kind === "issues-overview") {
      if (changed) await actions.render();
      return;
    }

    if (!S.doc) {
      const entry = readHash()?.entry || defaultEntry();
      if (entry) await actions.loadEntry(entry, { silent: true });
      else await actions.render();
      return;
    }
    const entry = S.doc.issue ? readHash(hashForEntry(S.doc)).entry
      : !docsMode() && S.doc.tab === "overview" ? overviewEntryForPath(S.doc.path) : entryForPath(S.doc.path);
    if (!entry || entry.kind === "issues-overview") {
      // Replace a deleted document's hash with the section landing.
      await actions.loadEntry(entry || defaultEntry());
      return;
    }
    await actions.loadEntry(entry, { silent: true, keepScroll: true, force: changed || S.justDone.size > 0 });
  }, 120);
}

function connectEvents() {
  const es = new EventSource("/api/events");
  es.onopen = () => setLive("up");
  es.onerror = () => setLive("stale");
  es.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === "change") {
        flashLive();
        scheduleRefresh();
      }
    } catch { /* ignore malformed events */ }
  };
}

export { setLive, toast, scheduleRefresh, connectEvents };
