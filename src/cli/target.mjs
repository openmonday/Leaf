/* Pick a view from the explicit target, not its parents or contents. */
import fs from "node:fs/promises";
import path from "node:path";
import { contextConfig } from "../lib/config/context.mjs";
import { lessonsConfig } from "../lib/config/lessons.mjs";
import { isDocName } from "../lib/documents/markdown.mjs";

export async function resolveTarget(input = ".", cwd = process.cwd()) {
  const abs = path.resolve(cwd, input);
  const stat = await fs.stat(abs).catch(() => null);
  if (!stat) throw new Error(`no such file or folder: ${input}`);

  const name = path.basename(abs);
  if (stat.isDirectory()) {
    const mode = name === contextConfig.directory ? "context"
      : name === lessonsConfig.directory ? "lessons" : "docs";
    return { mode, root: abs, route: null, file: false };
  }

  if (!stat.isFile()) throw new Error(`not a file or folder: ${input}`);
  if (!isDocName(name)) throw new Error(`not a Markdown file: ${input}`);
  return {
    mode: "docs", root: path.dirname(abs),
    route: `#/docs/${encodeURIComponent(name)}`, file: true,
  };
}
