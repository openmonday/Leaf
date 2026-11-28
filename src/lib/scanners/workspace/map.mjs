/* Walk map/ and validate module file front matter. */
import fs from "node:fs/promises";
import path from "node:path";
import { titleCase } from "../../documents/markdown.mjs";
import { parseModuleFile } from "./module-file.mjs";
import { readIfExists } from "./filesystem.mjs";

const MD_RE = /\.md$/i;

async function scanModuleFile(assist, rel, slug, diagnostics) {
  const md = await readIfExists(path.join(assist, rel));
  if (md == null) return null;
  const moduleFile = parseModuleFile(md);
  for (const problem of moduleFile.problems) {
    diagnostics.push({ severity: "warn", path: rel, message: `module file front matter: ${problem}` });
  }
  if (moduleFile.type === "feat" && !moduleFile.hasFeature) {
    diagnostics.push({ severity: "warn", path: rel, message: 'feat module file has no "## Feature" section' });
  }
  if (moduleFile.type === "refactor" && (!moduleFile.hasConstraints || !moduleFile.hasArchitecture)) {
    diagnostics.push({ severity: "warn", path: rel, message: 'refactor module file needs "## Constraints" and "## Architecture"' });
  }
  return {
    ...moduleFile,
    slug,
    path: rel,
    title: moduleFile.title || titleCase(path.basename(rel, ".md")),
  };
}

/** Every module file under `map/`, including module folders. */
export async function scanMap(assist, mapDirectory, diagnostics) {
  const moduleFiles = [];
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
      const moduleFile = await scanModuleFile(assist, childRel, slug, diagnostics);
      if (moduleFile) moduleFiles.push(moduleFile);
    }
  };
  await walk(mapDirectory);
  return { path: mapDirectory, moduleFiles };
}
