/* The visible top tabs and configured landing tab for the current tree. */

import { S, docsMode, lessonsMode } from "./state.js";
import { docsSections } from "./routing/entries.js";
import { lessonsTabs } from "./lessons/routes.js";

const WORKSPACE_TABS = ["glossary", "map", "issues"];
const TAB_LABELS = {
  overview: "Overview", glossary: "Glossary", map: "Map", issues: "Issues",
};

/** Top tabs in configured order, hidden ones left out. */
function tabDefs() {
  if (lessonsMode()) return lessonsTabs(S.tree);
  if (docsMode()) return docsSections().map((section) => ({ key: section.key, label: section.title }));
  const nav = S.tree?.nav;
  const order = Array.isArray(nav?.order) && nav.order.length ? nav.order : WORKSPACE_TABS;
  const hidden = new Set(nav?.hidden || []);
  const sections = order
    .filter((id) => TAB_LABELS[id] && !hidden.has(id))
    .map((id) => ({ key: id, label: TAB_LABELS[id] }));
  return [{ key: "overview", label: TAB_LABELS.overview }, ...sections];
}

/** The configured landing tab, or null when the default is automatic. */
function configuredDefault() {
  const preferred = S.tree?.nav?.default;
  return preferred && tabDefs().some((tab) => tab.key === preferred) ? preferred : null;
}

export { tabDefs, configuredDefault };
