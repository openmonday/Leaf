/* Select navigable entries from the loaded tree. No URL or DOM access. */

import { S } from "../state.js";
import { lessonsEntryForPath } from "../lessons/routes.js";

function issueBySlug(slug) {
  return (S.tree?.issues || []).find((issue) => issue.slug === slug) || null;
}

function recordBySlug(slug) {
  return (S.tree?.map?.records || []).find((record) => record.slug === slug) || null;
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
  const entry = entryForPath(path);
  return entry ? { ...entry, tab: "overview" } : null;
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
  const record = (t.map?.records || []).find((item) => item.path === path);
  if (record) return { kind: "record", path, title: record.title, tab: "map", record };
  for (const issue of t.issues || []) {
    if (issue.specPath === path) return { kind: "spec", path, title: issue.title, tab: "issues", issue };
    if (issue.researchPath === path) {
      return { kind: "research", path, title: "Research", tab: "issues", issue };
    }
    const task = (issue.tasks || []).find((item) => item.path === path);
    if (task) return { kind: "task", path, title: task.title, tab: "issues", issue, task };
  }
  const file = findTreeFile(t.files?.children || t.files || [], path);
  if (file) {
    return {
      kind: "doc",
      path,
      title: file.title || file.name,
      tab: "overview",
      section: { key: "overview", title: "Overview", kind: "overview" },
      file,
    };
  }
  return null;
}

export {
  entryForPath, firstOverviewEntry, issueBySlug, recordBySlug,
  defaultDocsEntry, docsEntryByTab, docsSection, docsSections,
};
