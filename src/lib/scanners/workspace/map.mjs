/* Walk map/ and validate the front matter of its records. */
import fs from "node:fs/promises";
import path from "node:path";
import { titleCase } from "../../documents/markdown.mjs";
import { parseRecord } from "./record.mjs";
import { readIfExists } from "./filesystem.mjs";

const MD_RE = /\.md$/i;

async function scanRecord(assist, rel, slug, diagnostics) {
  const md = await readIfExists(path.join(assist, rel));
  if (md == null) return null;
  const record = parseRecord(md);
  for (const problem of record.problems) {
    diagnostics.push({ severity: "warn", path: rel, message: `record front matter: ${problem}` });
  }
  if (record.type === "feat" && !record.hasFeature) {
    diagnostics.push({ severity: "warn", path: rel, message: 'feat record has no "## Feature" section' });
  }
  if (record.type === "refactor" && (!record.hasConstraints || !record.hasArchitecture)) {
    diagnostics.push({ severity: "warn", path: rel, message: 'refactor record needs "## Constraints" and "## Architecture"' });
  }
  return {
    ...record,
    slug,
    path: rel,
    title: record.title || titleCase(path.basename(rel, ".md")),
  };
}

/** Every record under `map/`, including module folders. */
export async function scanMap(assist, mapDirectory, diagnostics) {
  const records = [];
  const walk = async (rel) => {
    let entries;
    try {
      entries = await fs.readdir(path.join(assist, rel), { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(childRel);
        continue;
      }
      if (!entry.isFile() || !MD_RE.test(entry.name)) continue;
      const slug = childRel.slice(mapDirectory.length + 1).replace(/\.md$/, "");
      const record = await scanRecord(assist, childRel, slug, diagnostics);
      if (record) records.push(record);
    }
  };
  await walk(mapDirectory);
  return { path: mapDirectory, records };
}
