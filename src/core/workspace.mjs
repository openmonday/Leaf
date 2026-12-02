/* Build the page model for a folder: a Markdown tree plus whatever views the
 * lenses can derive from its contents. A lens that finds nothing contributes
 * nothing, and a lens that throws is reported as a diagnostic, so one odd file
 * can never blank the page. */
import fs from "node:fs/promises";
import path from "node:path";
import { BRAND } from "../brand.mjs";
import { LENSES } from "../lenses/index.mjs";
import { findPins } from "../lenses/pins.mjs";
import { dirname } from "../lenses/util.mjs";
import { walk } from "./walk.mjs";

const SEVERITY = { error: 0, warn: 1 };

export async function scanWorkspace(inputRoot) {
  const root = await fs.realpath(inputRoot);
  const st = await fs.stat(root);
  if (!st.isDirectory()) throw new Error("root is not a folder");

  const { tree, md, json, warnings } = await walk(root);
  const byDir = new Map();
  for (const f of md) {
    const dir = dirname(f.path);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(f);
  }
  const ctx = {
    root, md, json, byDir,
    readText: (rel) => fs.readFile(path.join(root, rel), "utf8").catch(() => null),
  };

  const views = [];
  const docs = {};
  const diagnostics = [...warnings];
  for (const lens of LENSES) {
    try {
      const out = await lens.scan(ctx);
      views.push(...out.views.map((v) => ({ ...v, id: `${v.lens}/${v.slug}` })));
      for (const { path: p, ...ref } of out.docs) (docs[p] ||= []).push(ref);
      diagnostics.push(...out.diagnostics);
    } catch (err) {
      diagnostics.push({ severity: "warn", path: ".", message: `${lens.label} view skipped: ${err?.message || err}` });
    }
  }
  diagnostics.sort((a, b) => (SEVERITY[a.severity] ?? 2) - (SEVERITY[b.severity] ?? 2));

  return {
    ok: true,
    app: BRAND.name,
    root,
    name: path.basename(root) || root,
    tree,
    docCount: md.length,
    recent: [...md].sort((a, b) => b.mtime - a.mtime).slice(0, 8).map(({ path: p, mtime }) => ({ path: p, mtime })),
    pins: findPins(md),
    views,
    docs,
    diagnostics,
  };
}
