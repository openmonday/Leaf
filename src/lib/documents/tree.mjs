/* Bounded Markdown discovery for the library and Context Overview trees.
 * The caller owns the root read and chooses which top-level entries to include. */
import fs from "node:fs/promises";
import path from "node:path";
import { isDocName, MAX_DOC_BYTES } from "./markdown.mjs";

const IGNORED = new Set(["node_modules", "dist", "build", "coverage", ".git"]);
export const MAX_FILES = 2000;
export const MAX_DEPTH = 12;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const natural = (a, b) => collator.compare(a, b);

/** README/index files first, then other documents, then subfolders. */
function nodeRank(node) {
  if (node.type === "file" && /^(readme|index)\.(md|markdown)$/i.test(node.name)) return 0;
  if (node.type === "file") return 1;
  return 2;
}

export function sortNodes(nodes) {
  return nodes.sort((a, b) => nodeRank(a) - nodeRank(b) || natural(a.name, b.name));
}

export function countFiles(nodes) {
  return nodes.reduce((n, node) => n + (node.type === "file" ? 1 : node.count), 0);
}

export async function discoverMarkdown(root, top, {
  isDocument = isDocName, skipRoot, onLargeDocument,
} = {}) {
  let files = 0;
  let truncated = false;

  async function walk(entries, rel, depth) {
    const nodes = [];
    for (const entry of entries) {
      if (files >= MAX_FILES) {
        truncated = true;
        break;
      }
      const { name } = entry;
      if (name.startsWith(".") || IGNORED.has(name) || (!rel && skipRoot?.(name))) continue;
      const child = rel ? `${rel}/${name}` : name;
      if (entry.isDirectory()) {
        if (depth >= MAX_DEPTH) {
          truncated = true;
          continue;
        }
        const nested = await fs.readdir(path.join(root, child), { withFileTypes: true }).catch(() => []);
        const children = sortNodes(await walk(nested, child, depth + 1));
        if (children.length) {
          nodes.push({ type: "dir", name, path: child, title: name, count: countFiles(children), children });
        }
      } else if (entry.isFile() && isDocument(name)) {
        const stat = await fs.stat(path.join(root, child)).catch(() => null);
        if (!stat?.isFile()) continue;
        if (stat.size > MAX_DOC_BYTES) {
          onLargeDocument?.(child);
          continue;
        }
        files += 1;
        nodes.push({ type: "file", name, path: child, title: name, mtime: stat.mtimeMs });
      }
    }
    return nodes;
  }

  return { nodes: await walk(top, "", 0), truncated };
}
