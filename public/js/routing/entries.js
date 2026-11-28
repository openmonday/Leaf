/* Select navigable entries from the loaded tree. No URL or DOM access. */

import { S } from "../state.js";
import { lessonsEntryForPath } from "../lessons/routes.js";
import { ISSUE_DOCUMENTS } from "../context/issues.js";

function issuesOverviewEntry() {
  return { kind: "issues-overview", tab: "issues", title: "Issues" };
}

function issueDocumentEntry(issue, kind) {
  const { field, label } = ISSUE_DOCUMENTS[kind];
  const path = issue?.[field];
  if (!path) return null;
  return { kind, path, title: kind === "spec" ? issue.title : label, tab: "issues", issue };
}

function issueBySlug(slug) {
  return (S.tree?.issues || []).find((issue) => issue.slug === slug) || null;
}

function moduleFileBySlug(slug) {
  return (S.tree?.map?.moduleFiles || []).find((moduleFile) => moduleFile.slug === slug) || null;
}

function docsSections() {
  return S.tree?.sections || [];
}

function docsSection(keyName) {
  return docsSections().find((section) => section.key === keyName) || null;
}

function findTreeFile(nodes, path) {
  for (const node of nodes || []) {
    if (node.type === "file" && node.path === path) return node;
    if (node.type === "dir") {
      const hit = findTreeFile(node.children, path);
      if (hit) return hit;
    }
  }
  return null;
}

function firstTreeFile(nodes) {
  for (const node of nodes || []) {
    if (node.type === "file") return node;
    if (node.type === "dir") {
      const hit = firstTreeFile(node.children);
      if (hit) return hit;
    }
  }
  return null;
}

function docsEntryForFile(section, file) {
  return {
    kind: "doc",
    path: file.path,
    title: file.title,
    tab: section.key,
    section,
    file,
  };
}

function docsEntryByPath(path) {
  for (const section of docsSections()) {
    const file = findTreeFile(section.tree, path);
    if (file) return docsEntryForFile(section, file);
  }
  return null;
}

function docsEntryByTab(tab) {
  const section = docsSection(tab) || docsSections()[0];
  if (!section || !section.firstPath) return null;
  return docsEntryByPath(section.firstPath);
}

function defaultDocsEntry() {
  const overview = docsSections().find((section) => section.kind === "overview");
  const first = overview || docsSections()[0];
  return first ? docsEntryByTab(first.key) : null;
}

function overviewEntryForPath(path) {
  const file = findTreeFile(S.tree?.files?.children || S.tree?.files || [], path);
  if (!file) return null;
  return {
    kind: "doc",
    path,
    title: file.title || file.name,
    tab: "overview",
    section: { key: "overview", title: "Overview", kind: "overview" },
    file,
  };
}

function firstOverviewEntry() {
  const file = firstTreeFile(S.tree?.files?.children || S.tree?.files || []);
  return file ? overviewEntryForPath(file.path) : null;
}

function entryForPath(path) {
  const t = S.tree;
  if (!t || !path) return null;
  if (t.mode === "docs") return docsEntryByPath(path);
  if (t.mode === "lessons") return lessonsEntryForPath(t, path);
  if (t.glossary?.exists && t.glossary.path === path) {
    return { kind: "glossary", path, title: t.glossary.title || "Glossary", tab: "glossary" };
  }
  const moduleFile = (t.map?.moduleFiles || []).find((item) => item.path === path);
  if (moduleFile) return { kind: "module-file", path, title: moduleFile.title, tab: "map", moduleFile };
  for (const issue of t.issues || []) {
    for (const [kind, { field }] of Object.entries(ISSUE_DOCUMENTS)) {
      if (issue[field] === path) return issueDocumentEntry(issue, kind);
    }
  }
  return overviewEntryForPath(path);
}

export {
  entryForPath, firstOverviewEntry, overviewEntryForPath, issueBySlug, issueDocumentEntry, issuesOverviewEntry, moduleFileBySlug,
  defaultDocsEntry, docsEntryByTab, docsSection, docsSections,
};
