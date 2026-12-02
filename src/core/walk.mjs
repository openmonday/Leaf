/* One bounded walk over the target folder. It collects Markdown documents (the
 * browsable tree) and small JSON files (candidates for the plan lens) in a
 * single pass, so lenses never touch the disk to discover files.
 *
 * Nothing here knows a folder layout. Dot-folders are walked, because tools
 * keep their state in them; only well-known noise and nested git checkouts
 * (other people's code) are skipped. */
import fs from "node:fs/promises";
import path from "node:path";
import { isDocName, MAX_DOC_BYTES } from "./markdown.mjs";

const IGNORED = new Set([
  "node_modules", "dist", "build", "coverage", "target", "out", "vendor",
  "__pycache__", ".git", ".svn", ".hg", ".idea", ".vscode", ".cache", ".venv",
  ".next", ".turbo", ".DS_Store", ".Trash",
]);
const NOISY_JSON = /^(package(-lock)?|tsconfig.*|jsconfig.*|\.?eslintrc.*|composer(\.lock)?|deno|bun\.lock)\.json$/i;

export const MAX_FILES = 3000;
export const MAX_DEPTH = 14;
const MAX_JSON_FILES = 400;
const MAX_JSON_BYTES = 512 * 1024;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export const natural = (a, b) => collator.compare(a, b);

/** README/index first, then other documents, then folders. */
function nodeRank(node) {
  if (node.type === "file" && /^(readme|index)\.(md|markdown)$/i.test(node.name)) return 0;
  return node.type === "file" ? 1 : 2;
}

export function sortNodes(nodes) {
  return nodes.sort((a, b) => nodeRank(a) - nodeRank(b) || natural(a.name, b.name));
}

export const countFiles = (nodes) => nodes.reduce((n, node) => n + (node.type === "file" ? 1 : node.count), 0);

export async function walk(root) {
  const md = [];
  const json = [];
  const warnings = [];
  let truncated = false;

  async function visit(rel, depth) {
    let entries;
    try {
      entries = await fs.readdir(path.join(root, rel), { withFileTypes: true });
    } catch {
      return [];
    }
    // A nested repository is somebody else's project, not this workspace.
    if (rel && entries.some((e) => e.name === ".git")) return [];

    const nodes = [];
    for (const entry of entries) {
      const { name } = entry;
      if (IGNORED.has(name) || name === ".DS_Store") continue;
      if (md.length >= MAX_FILES) { truncated = true; break; }
      const child = rel ? `${rel}/${name}` : name;
      if (entry.isDirectory()) {
        if (depth >= MAX_DEPTH) { truncated = true; continue; }
        const children = sortNodes(await visit(child, depth + 1));
        if (children.length) nodes.push({ type: "dir", name, path: child, count: countFiles(children), children });
      } else if (entry.isFile()) {
        const isMd = isDocName(name);
        const isJson = !isMd && /\.json$/i.test(name) && !NOISY_JSON.test(name);
        if (!isMd && !isJson) continue;
        const stat = await fs.stat(path.join(root, child)).catch(() => null);
        if (!stat?.isFile()) continue;
        if (isMd) {
          if (stat.size > MAX_DOC_BYTES) {
            warnings.push({ severity: "warn", path: child, message: "document is larger than 2 MB and was skipped" });
            continue;
          }
          md.push({ path: child, mtime: stat.mtimeMs, size: stat.size });
          nodes.push({ type: "file", name, path: child, mtime: stat.mtimeMs });
        } else if (stat.size <= MAX_JSON_BYTES && json.length < MAX_JSON_FILES) {
          json.push({ path: child, mtime: stat.mtimeMs, size: stat.size });
        }
      }
    }
    return nodes;
  }

  const tree = sortNodes(await visit("", 0));
  if (truncated) {
    warnings.push({ severity: "warn", path: ".", message: `the tree was limited to ${MAX_FILES} documents and ${MAX_DEPTH} levels` });
  }
  return { tree, md, json, warnings };
}
