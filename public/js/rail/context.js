/* Context Overview, Glossary, Map and Issues rail content. */

import { S } from "../state.js";
import { actions } from "../actions.js";
import { cmd, el, glyph } from "../dom.js";
import { issueIndex, key, num, shortState, tallyText } from "../context/tasks.js";
import { docsCount, docsNode, folderIcon, folderRow, row } from "./tree.js";

function progressLine(issue, cls = "") {
  const { states } = issueIndex(issue);
  const tasks = issue.tasks || [];
  return el("div", {
    class: `progress ${cls}`.trim(), role: "img", "aria-label": tallyText(issue),
  }, tasks.map((t) => el("i", { "data-kind": states.get(key(t.n))?.kind || "unknown" })));
}

function taskRow(issue, task) {
  const st = issueIndex(issue).states.get(key(task.n));
  const done = S.justDone.has(task.path);
  const dot = el("i", {
    class: `dot${done ? " just-done" : ""}`,
    "data-status": task.status,
    "data-kind": st.kind,
  }, [glyph(st.kind, 12)]);
  const li = row({
    cls: "row-task",
    lead: el("span", { class: "row-lead" }, [dot, el("span", { class: "row-n" }, [num(task.n)])]),
    label: task.title,
    active: S.doc?.path === task.path,
    path: task.path,
    onClick: () => actions.open(task.path),
  });
  li.firstChild.title = `${task.title} — ${shortState(st)} · Status: ${task.statusRaw}`;
  return li;
}

function issueGroup(issue) {
  const isOpen = S.doc?.issue?.slug === issue.slug;
  const total = (issue.tasks || []).length;
  const head = el("button", {
    type: "button",
    class: "issue-row",
    "aria-expanded": String(isOpen),
    title: `${issue.title} — ${tallyText(issue)}`,
    onclick: () => (issue.specPath ? actions.open(issue.specPath) : actions.loadEntry(null)),
  }, [
    folderIcon(),
    el("span", { class: "issue-title" }, [issue.title, el("span", { class: "issue-slash" }, ["/"])]),
    el("span", { class: "issue-count", title: tallyText(issue) }, [total ? `${issue.progress.done}/${issue.progress.total}` : "—"]),
  ]);
  const kids = [head];
  if (total) kids.push(progressLine(issue, "progress-rail"));
  if (isOpen) {
    const list = [];
    if (issue.specPath) {
      list.push(row({
        cls: "row-spec",
        lead: el("span", { class: "row-lead" }, [el("span", { class: "row-n" }, ["spec"])]),
        label: "Overview",
        active: S.doc?.kind === "spec",
        path: issue.specPath,
        onClick: () => actions.open(issue.specPath),
      }));
    }
    if (issue.researchPath) {
      list.push(row({
        cls: "row-research",
        lead: el("span", { class: "row-lead" }, [el("span", { class: "row-n" }, ["research"])]),
        label: "Report",
        active: S.doc?.kind === "research",
        path: issue.researchPath,
        onClick: () => actions.open(issue.researchPath),
      }));
    }
    for (const task of issue.tasks || []) {
      if (task.n != null) list.push(taskRow(issue, task));
    }
    kids.push(el("ul", { class: "tree doc-tree issue-docs" }, list));
  }
  return el("li", { class: `issue${isOpen ? " is-open" : ""}` }, kids);
}

// Keep the spec/task view, but put it under an `issues/` tree root so the rail
// reads like the rest of the filesystem.
function issueRoot(issues, path = "issues") {
  if (!(issues || []).length) return null;
  const count = issues.reduce((n, issue) => n
    + (issue.specPath ? 1 : 0) + (issue.researchPath ? 1 : 0) + (issue.tasks || []).length, 0);
  const list = el("ul", { class: "issues doc-tree issue-list" }, issues.map(issueGroup));
  return el("ul", { class: "tree doc-tree issue-tree" }, [folderRow({ path, name: path }, count, list)]);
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
      sub: "GLOSSARY.md",
      active: S.doc?.path === t.glossary.path,
      path: t.glossary.path,
      onClick: () => actions.open(t.glossary.path),
    })]);
  }
  if (S.tab === "map") {
    const fallback = (t.map?.records || []).map((record) => ({
      type: "file",
      name: record.path.split("/").pop(),
      path: record.path,
      title: record.title,
    }));
    const root = dirRoot("map", fallback);
    return root ? el("ul", { class: "tree doc-tree" }, [docsNode(root)]) : null;
  }
  return issueRoot(t.issues, "issues");
}


function emptyListHint() {
  if (S.tab === "overview") {
    return el("p", { class: "empty" }, ["No Markdown files in this workspace yet."]);
  }
  if (S.tab === "glossary") {
    return el("p", { class: "empty" }, ["No glossary yet. Run ", cmd("/setup-context"), " to create ", cmd("GLOSSARY.md"), "."]);
  }
  if (S.tab === "map") {
    return el("p", { class: "empty" }, ["No records yet. Run ", cmd("/draw-map"), " to record the committed code."]);
  }
  return el("p", { class: "empty" }, ["No issues yet. Run ", cmd("/to-spec"), " to write a spec, then ", cmd("/to-tasks"), " to split it into tasks."]);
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
