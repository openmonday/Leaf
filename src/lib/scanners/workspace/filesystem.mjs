/* Filesystem access for a `.context` workspace.
 *
 * The workspace is the `.context/` directory at a project root: the glossary,
 * the map records, the issues, and checkouts of reference projects. Everything
 * is read-only and stays inside that directory. */
import fs from "node:fs/promises";
import path from "node:path";
import { MAX_DOC_BYTES } from "../../documents/markdown.mjs";

export async function readIfExists(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
}

export async function listDir(dir) {
  try {
    return (await fs.readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isFile() && d.name.endsWith(".md") && !d.name.startsWith("."))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

export async function listSubdirs(dir) {
  try {
    return (await fs.readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

/** Reference checkouts aren't documents in the Context view. */
function isReferencePath(rel, referenceDirectory) {
  return rel.split("/")[0] === referenceDirectory;
}

/** Resolve a client-supplied relative path to a readable markdown file inside the workspace. */
export async function resolveDoc(assist, rel, referenceDirectory) {
  if (typeof rel !== "string" || !rel || rel.includes("\0")) return null;
  if (!rel.endsWith(".md")) return null;
  if (isReferencePath(rel, referenceDirectory)) return null;

  const root = await fs.realpath(assist);
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  if (isReferencePath(path.relative(root, abs).split(path.sep).join("/"), referenceDirectory)) return null;

  let real;
  try {
    real = await fs.realpath(abs);
  } catch {
    return null;
  }
  if (!real.startsWith(root + path.sep)) return null;

  const st = await fs.stat(real).catch(() => null);
  if (!st?.isFile() || st.size > MAX_DOC_BYTES) return null;

  return { real, mtime: st.mtimeMs };
}

export async function readDoc(assist, rel, referenceDirectory) {
  const hit = await resolveDoc(assist, rel, referenceDirectory);
  if (!hit) return null;
  const md = await fs.readFile(hit.real, "utf8");
  return { md, mtime: hit.mtime };
}
