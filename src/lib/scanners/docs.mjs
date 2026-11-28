/* Build a library from ordinary Markdown. Top-level directories are sections;
 * root-level Markdown files occupy a synthetic Overview section. */
import fs from "node:fs/promises";
import path from "node:path";
import { discoverMarkdown, MAX_DEPTH, MAX_FILES, natural, sortNodes } from "../documents/tree.mjs";
import { titleCase } from "../documents/markdown.mjs";

// Discovery sorts files before folders and drops empty folders.
function firstDocument(nodes) {
  const first = nodes[0];
  if (!first) return null;
  return first.type === "file" ? first.path : firstDocument(first.children);
}

export async function scanDocs(inputRoot) {
  const root = await fs.realpath(inputRoot);
  const st = await fs.stat(root);
  if (!st.isDirectory()) throw new Error("docs root is not a folder");

  const diagnostics = [];
  const top = await fs.readdir(root, { withFileTypes: true });
  const { nodes, truncated } = await discoverMarkdown(root, top, {
    onLargeDocument: (rel) => diagnostics.push({
      severity: "warn", path: rel, message: "document is larger than 2 MB and was skipped",
    }),
  });
  const rootFiles = [];
  const sections = [];
  for (const node of nodes) {
    if (node.type === "file") rootFiles.push(node);
    else sections.push({
      key: node.name,
      kind: "docs",
      title: titleCase(node.name),
      path: node.path,
      firstPath: firstDocument(node.children),
      count: node.count,
      tree: node.children,
    });
  }
  sections.sort((a, b) => natural(a.title, b.title));

  if (rootFiles.length) {
    const tree = sortNodes(rootFiles);
    // Keep a synthetic key that cannot shadow a real top-level `home/` folder.
    let homeKey = "home";
    for (let n = 2; sections.some((section) => section.key === homeKey); n += 1) {
      homeKey = `home-${n}`;
    }
    sections.unshift({
      key: homeKey,
      kind: "overview",
      title: "Overview",
      path: "",
      firstPath: firstDocument(tree),
      count: tree.length,
      tree,
    });
  }

  if (truncated) {
    diagnostics.push({
      severity: "warn",
      path: ".",
      message: `docs tree was limited to ${MAX_FILES} files and ${MAX_DEPTH} levels`,
    });
  }

  return { ok: true, mode: "docs", root, name: path.basename(root), sections, diagnostics };
}
