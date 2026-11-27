/* File/folder rows and expansion shared by Context and library rails. */

import { S } from "../state.js";
import { actions } from "../actions.js";
import { el, plural, svgEl } from "../dom.js";

function row({ label, lead, sub, active, path, onClick, cls = "", title }) {
  const b = el("button", {
    type: "button",
    class: `row ${cls}`.trim(),
    "aria-current": active ? "true" : "false",
    title: title || label,
    onclick: onClick,
  }, [
    lead || null,
    el("span", { class: "row-label" }, [label]),
    sub ? el("span", { class: "row-sub" }, [sub]) : null,
  ]);
  if (path) b.dataset.path = path;
  return el("li", {}, [b]);
}

// Folders are open by default. A collapsed folder is remembered for the life
// of the page, but navigating into a nested document reopens its whole branch.
const closedDocs = new Set();
let lastDocsActive = null;

function docsParents(path) {
  const parts = String(path || "").split("/").slice(0, -1).filter(Boolean);
  const out = [];
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    out.push(current);
  }
  return out;
}

function revealDocsBranch(path) {
  if (!path || path === lastDocsActive) return;
  lastDocsActive = path;
  closedDocs.delete(""); // the workspace root is an ancestor of every document
  for (const parent of docsParents(path)) closedDocs.delete(parent);
}

function docsCount(node) {
  if (node.type === "file") return 1;
  return (node.children || []).reduce((n, c) => n + docsCount(c), 0);
}

function onDocsPath(node) {
  const p = S.doc?.path;
  if (!p) return false;
  if (node.path === "") return true; // the workspace root
  return p === node.path || p.startsWith(`${node.path}/`);
}

const openDoc = (path) => actions.open(path);

// Hairline connectors join each folder to its children. The child that leads
// to the open document, and the siblings the line passes on the way, turn clay.
function docsList(nodes, openPath = openDoc) {
  const lead = nodes.findIndex(onDocsPath);
  return el("ul", { class: "tree doc-tree" }, nodes.map((child, i) => {
    const li = docsNode(child, openPath);
    if (i === lead) li.classList.add("on-path");
    else if (i < lead) li.classList.add("through-path");
    return li;
  }));
}

function folderIcon() {
  return svgEl("svg", {
    class: "doc-icon",
    viewBox: "0 0 16 16",
    width: "15",
    height: "15",
    "aria-hidden": "true",
    focusable: "false",
  }, [svgEl("path", {
    d: "M1.75 4.25c0-.7.55-1.25 1.25-1.25h3.1l1.5 1.6h5.4c.7 0 1.25.55 1.25 1.25v6.4c0 .7-.55 1.25-1.25 1.25H3c-.7 0-1.25-.55-1.25-1.25z",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.3",
    "stroke-linejoin": "round",
  })]);
}

function docsNode(node, openPath = openDoc) {
  if (node.type === "dir") {
    return folderRow(node, docsCount(node), docsList(node.children || [], openPath));
  }
  return row({
    cls: "row-doc",
    label: node.title || node.name,
    title: `${node.title || node.name} — ${node.path}`,
    active: S.doc?.path === node.path,
    path: node.path,
    onClick: () => openPath(node.path),
  });
}

function folderRow(node, count, children) {
  const details = el("details", {
    class: `doc-details${onDocsPath(node) ? " is-branch" : ""}`,
    open: closedDocs.has(node.path) ? null : "",
  }, [
    el("summary", {
      class: "doc-folder-name",
      title: `${node.title || node.name} — ${plural(count, "document")}, collapse or expand`,
    }, [
      folderIcon(),
      el("span", { class: "doc-folder-label" }, [node.title || node.name]),
      el("span", { class: "doc-count" }, [String(count)]),
    ]),
    children,
  ]);
  details.addEventListener("toggle", () => {
    if (details.open) closedDocs.delete(node.path);
    else closedDocs.add(node.path);
  });
  return el("li", { class: "doc-folder" }, [details]);
}

export { docsCount, docsNode, folderIcon, folderRow, revealDocsBranch, row };
