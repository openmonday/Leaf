/* Assemble the Context navigation model from its independent scans. */
import path from "node:path";
import { headings } from "../../documents/markdown.mjs";
import { scanIssues } from "./issues.mjs";
import { scanMap } from "./map.mjs";
import { readIfExists } from "./filesystem.mjs";
import { scanWorkspaceFiles } from "./files.mjs";

/** Build the navigation model for the page. */
export async function scanWorkspace(assist, { glossaryPath, mapDirectory, issuesDirectory, referenceDirectory }) {
  const diagnostics = [];

  const glossaryMd = await readIfExists(path.join(assist, glossaryPath));
  const glossary = {
    exists: glossaryMd != null,
    path: glossaryPath,
    title: "Glossary",
    headings: glossaryMd ? headings(glossaryMd).filter((h) => h.level === 2).map((h) => h.text) : [],
  };

  const map = await scanMap(assist, mapDirectory, diagnostics);
  const issues = await scanIssues(assist, issuesDirectory, diagnostics);
  const files = await scanWorkspaceFiles(assist, referenceDirectory);

  const severityRank = { error: 0, warn: 1 };
  diagnostics.sort((a, b) => (severityRank[a.severity] ?? 2) - (severityRank[b.severity] ?? 2));

  return {
    ok: true,
    mode: "context",
    root: assist,
    glossary,
    map,
    issues,
    files,
    diagnostics,
  };
}
