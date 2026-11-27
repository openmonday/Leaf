/* Bind the selected root to one scanner, read policy, and report. Lifecycle
 * and HTTP endpoints stay shared across the three content modes. */
import { REFERENCE_DIR, readDoc, scanWorkspace } from "../lib/scan.mjs";
import { readAsset, readMarkdown } from "../lib/documents/read.mjs";
import { scanDocs } from "../lib/docs/scan.mjs";
import { scanLessons } from "../lib/lessons/scan.mjs";
import { report, reportDocs, reportLessons } from "./report.mjs";

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function selectServerMode(mode, root) {
  switch (mode) {
    case "context":
    case "leaf": // Legacy direct handler callers use this name for Context.
      return {
        scan: () => scanWorkspace(root),
        doc: (rel) => readDoc(root, rel),
        asset: (rel) => readAsset(root, rel, { deny: [REFERENCE_DIR] }),
        nav: true,
        report,
        counts: (r) => `${count(r.issues, "issue")} · ${count(r.tasks, "task")} (${r.done} done) · ${count(r.records, "map record")}`,
        checkHint: "node src/serve.mjs --check",
      };
    case "docs":
      return {
        scan: () => scanDocs(root),
        doc: (rel) => readMarkdown(root, rel),
        asset: (rel) => readAsset(root, rel),
        report: reportDocs,
        counts: (r) => `${count(r.sections, "section")} · ${count(r.docs, "document")}`,
        checkHint: `node src/serve.mjs --check --docs ${root}`,
      };
    case "lessons":
      return {
        scan: () => scanLessons(root),
        doc: (rel) => readMarkdown(root, rel),
        asset: (rel) => readAsset(root, rel),
        report: reportLessons,
        counts: (r) => `${count(r.topics, "topic")} · ${count(r.lessons, "lesson")} (${r.done} done, ${r.skipped} skipped) · ${count(r.docs, "document")}`,
        checkHint: "leaf --check <path>",
      };
    default:
      throw new Error(`unknown server mode: ${mode}`);
  }
}
