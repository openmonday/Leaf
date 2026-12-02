/* Resolve what to open. A folder is served as-is; a Markdown file is served
 * from its containing folder and opened in the browser. Nothing about the
 * folder's name or position selects a view. */
import fs from "node:fs/promises";
import path from "node:path";
import { isDocName } from "../core/markdown.mjs";

export async function resolveTarget(input = ".", cwd = process.cwd()) {
  const abs = path.resolve(cwd, input);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat) throw new Error(`no such file or folder: ${input}`);

  if (stat.isDirectory()) return { root: abs, route: null, file: false };
  if (!stat.isFile()) throw new Error(`not a file or folder: ${input}`);
  const name = path.basename(abs);
  if (!isDocName(name)) throw new Error(`not a Markdown file: ${input}`);
  return { root: path.dirname(abs), route: `#/doc/${encodeURIComponent(name)}`, file: true };
}
