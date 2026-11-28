/* Context Overview, Glossary, Map and Issues rail content. */

import { S } from "../state.js";
import { actions } from "../actions.js";
import { cmd, el, glyph } from "../dom.js";
import { ISSUE_DOCUMENTS, issueCompletionId, issueState } from "../context/issues.js";
import { issueDocumentEntry } from "../routing/entries.js";
import { hashForEntry } from "../routing/hash.js";
import { docsCount, docsNode, row } from "./tree.js";

function issueGroup(issue, bySlug) {
  const { kind, label, detail } = issueState(issue, bySlug);
  const done = S.justDone.has(issueCompletionId(issue.slug));
  const docs = Object.entries(ISSUE_DOCUMENTS).flatMap(([kind, { label }]) => {
    const entry = issueDocumentEntry(issue, kind);
    return entry ? [el("a", {
      href: hashForEntry(entry),
      "aria-current": S.doc?.path === entry.path ? "true" : null,
      "aria-label": `${issue.title} — ${label}`,
    }, [label])] : [];
  });
  return el("li", { class: "issue" }, [
    el("div", { class: "issue-row" }, [
      el("span", { class: `dot${done ? " just-done" : ""}` }, [glyph(kind, 12)]),
      el("span", { class: "issue-title" }, [issue.title]),
      el("span", { class: "issue-status", "data-kind": kind, title: issue.statusRaw ? `${detail} · Status: ${issue.statusRaw}` : detail }, [label]),
    ]),
    el("div", { class: "issue-docs" }, docs.length ? docs : ["No documents"]),
  ]);
}

function issuesList(issues = []) {
  if (!issues.length) return null;
  const bySlug = new Map(issues.map((issue) => [issue.slug, issue]));
  return el("ul", { class: "tree issue-list" }, issues.map((issue) => issueGroup(issue, bySlug)));
}

function findDirNode(nodes, path) {
  for (const node of nodes || []) {
    if (node.type !== "dir") continue;
    if (node.path === path) return node;
    const hit = findDirNode(node.children, path);
    if (hit) return hit;
  }
  return null;
}

function dirRoot(path, fallbackChildren = []) {
  const node = findDirNode(S.tree?.files?.children, path);
  const children = node?.children || fallbackChildren;
  if (!children.length) return null;
  return {
    type: "dir",
    name: path.split("/").pop(),
    title: path.split("/").pop(),
    path,
    count: children.reduce((n, child) => n + docsCount(child), 0),
    children,
  };
}

function docList() {
  const t = S.tree || {};
  if (S.tab === "glossary") {
    if (!t.glossary?.exists) return null;
    return el("ul", { class: "tree" }, [row({
      label: "Glossary",
      sub: t.glossary.path,
      active: S.doc?.path === t.glossary.path,
      path: t.glossary.path,
      onClick: () => actions.open(t.glossary.path),
    })]);
  }
  if (S.tab === "map") {
    const fallback = (t.map?.moduleFiles || []).map((moduleFile) => ({
      type: "file",
      name: moduleFile.path.split("/").pop(),
      path: moduleFile.path,
      title: moduleFile.title,
    }));
    const root = dirRoot(t.map?.path || "map", fallback);
    return root ? el("ul", { class: "tree doc-tree" }, [docsNode(root)]) : null;
  }
  return issuesList(t.issues);
}

function emptyListHint() {
  if (S.tab === "overview") {
    return el("p", { class: "empty" }, ["No Markdown files in this workspace yet."]);
  }
  if (S.tab === "glossary") {
    return el("p", { class: "empty" }, ["No glossary yet. Run ", cmd("/setup-context"), " to create ", cmd("GLOSSARY.md"), "."]);
  }
  if (S.tab === "map") {
    return el("p", { class: "empty" }, ["No module files yet. Run ", cmd("/draw-map"), " to describe the committed code."]);
  }
  return el("p", { class: "empty" }, ["No issues yet. Run ", cmd("/to-issues"), " to add an issue."]);
}

export function contextRail() {
  const label = S.tab === "overview"
    ? "Overview"
    : S.tab === "glossary" ? "Glossary" : S.tab === "map" ? "Map" : "Issues";
  let list;
  if (S.tab === "overview") {
    const root = S.tree?.files;
    list = root?.children?.length
      ? el("ul", { class: "tree doc-tree" }, [docsNode(root, (path) => actions.open(path, { tab: "overview" }))])
      : null;
  } else {
    list = docList();
  }
  const content = el("nav", { class: "rail-block", "aria-label": label }, [list || emptyListHint()]);
  return { label, content };
}
