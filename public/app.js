/* leaf page client entry.
 *
 * The UI is split into focused modules under `js/`. This file wires the shared
 * action registry and starts the page; all reads go through the
 * same API and hash routes as before. */
import { actions } from "./js/actions.js";
import { S, docsMode, lessonsMode } from "./js/state.js";
import { defaultDocsEntry, docsSections } from "./js/routing/entries.js";
import { configuredDefault, tabDefs } from "./js/tabs.js";
import { connectEvents } from "./js/live.js";
import { defaultEntry, entryForTab, readHash, writeHash } from "./js/routing/hash.js";
import { loadEntry, open } from "./js/navigation.js";
import { refreshTree } from "./js/data.js";
import { render, renderTabs } from "./js/render.js";
import { renderGraph } from "./js/graph/index.js";
import { initPanel, initRailSplit, showArticle } from "./js/panel.js";
import { initTheme } from "./js/theme.js";
import { tabs } from "./js/refs.js";

Object.assign(actions, {
  open,
  loadEntry,
  render,
  renderGraph,
  refreshTree,
  showArticle,
});

function bindTabs() {
  tabs.addEventListener("click", async (ev) => {
    const b = ev.target.closest?.(".tab");
    if (!b || !tabs.contains(b)) return;
    S.tab = b.dataset.tab;
    const loc = readHash();
    const atIssuesTab = !docsMode() && !lessonsMode() && S.tab === "issues";
    const entry = !atIssuesTab && !lessonsMode() && loc?.tab === S.tab && loc.entry
      || entryForTab(S.tab);
    await loadEntry(entry, { silent: true });
    writeHash(entry);
    renderTabs();
  });
}

async function boot() {
  bindTabs();
  initPanel();
  initRailSplit();
  try { await document.fonts?.ready; } catch { /* measure with fallbacks */ }
  await refreshTree();
  const loc = readHash();
  if (loc) S.tab = loc.tab;
  else if (docsMode()) {
    const first = defaultDocsEntry();
    S.tab = first?.tab || docsSections()[0]?.key || "";
  }
  else {
    const preferred = configuredDefault();
    S.tab = preferred || "overview";
    const visible = tabDefs().map((tab) => tab.key);
    if (!visible.includes(S.tab)) S.tab = visible[0] || "overview";
  }
  const entry = loc ? (loc.entry || entryForTab(loc.tab)) : defaultEntry();
  if (!loc && docsMode() && entry) S.tab = entry.tab;
  await loadEntry(entry, { silent: true });
  writeHash(entry);
  connectEvents();
}

window.addEventListener("hashchange", async () => {
  const loc = readHash();
  if (!loc) return;
  if (lessonsMode() || loc.entry?.kind === "issues-overview") writeHash(loc.entry);
  S.tab = loc.tab;
  await loadEntry(loc.entry || entryForTab(loc.tab), { silent: true });
  renderTabs();
});

initTheme();
boot();
