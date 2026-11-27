/* Markdown library rail: Overview combines sections, other tabs show one root. */

import { S } from "../state.js";
import { el } from "../dom.js";
import { docsSection, docsSections } from "../routing/entries.js";
import { docsCount, docsNode } from "./tree.js";

// The Overview tree: root files first, then every top-level folder. Other
// tabs show their own section root instead, the way an IDE opens a subfolder.
function docsRoot() {
  const sections = docsSections();
  const children = [];
  for (const section of sections) {
    if (section.kind !== "overview") continue;
    children.push(...(section.tree || []));
    break;
  }
  for (const section of sections) {
    if (section.kind === "overview" || !section.path) continue;
    const kids = section.tree || [];
    if (!kids.length) continue;
    children.push({
      type: "dir",
      name: section.path,
      title: section.path,
      path: section.path,
      count: kids.reduce((n, child) => n + docsCount(child), 0),
      children: kids,
    });
  }
  if (!children.length) return null;
  return {
    type: "dir",
    name: S.tree?.name || "Documents",
    title: S.tree?.name || "Documents",
    path: "",
    count: children.reduce((n, child) => n + docsCount(child), 0),
    children,
  };
}

function sectionRoot(section) {
  const children = section?.tree || [];
  if (!children.length || !section?.path) return null;
  return {
    type: "dir",
    name: section.path,
    title: section.path,
    path: section.path,
    count: children.reduce((n, child) => n + docsCount(child), 0),
    children,
  };
}

export function libraryRail() {
  const section = docsSection(S.tab) || docsSections()[0] || null;
  const label = section?.title || "Documents";
  const root = section?.kind === "overview" ? docsRoot() : sectionRoot(section);
  const list = root
    ? el("ul", { class: "tree doc-tree" }, [docsNode(root)])
    : el("p", { class: "empty" }, ["No Markdown documents in this section."]);
  const content = el("nav", { class: "rail-block", "aria-label": label }, [list]);
  return { label, content };
}
