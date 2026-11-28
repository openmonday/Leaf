/* Bind the selected root to one scanner, read policy, and report. Lifecycle
 * and HTTP endpoints stay shared across the three content modes. */
import { contextConfig } from "../lib/config/context.mjs";
import { lessonsConfig } from "../lib/config/lessons.mjs";
import { readAsset, readMarkdown } from "../lib/documents/read.mjs";
import { scanDocs } from "../lib/scanners/docs.mjs";
import { scanTopics } from "../lib/scanners/topics.mjs";
import { readDoc } from "../lib/scanners/workspace/filesystem.mjs";
import { scanWorkspace } from "../lib/scanners/workspace/scan.mjs";
import { report, reportDocs, reportLessons } from "./report.mjs";

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function selectServerMode(mode, root) {
  switch (mode) {
    case "context":
      return {
        scan: () => scanWorkspace(root, contextConfig),
        doc: (rel) => readDoc(root, rel, contextConfig.referenceDirectory),
        asset: (rel) => readAsset(root, rel, { deny: [contextConfig.referenceDirectory] }),
        nav: true,
        report,
        counts: (r) => `${count(r.issues, "issue")} · ${count(r.tasks, "task")} (${r.done} done) · ${count(r.records, "map record")}`,
      };
    case "docs":
      return {
        scan: () => scanDocs(root),
        doc: (rel) => readMarkdown(root, rel),
        asset: (rel) => readAsset(root, rel),
        report: reportDocs,
        counts: (r) => `${count(r.sections, "section")} · ${count(r.docs, "document")}`,
      };
    case "lessons":
      return {
        scan: async () => ({ ...(await scanTopics(root, lessonsConfig)), mode }),
        doc: (rel) => readMarkdown(root, rel),
        asset: (rel) => readAsset(root, rel),
        report: reportLessons,
        counts: (r) => `${count(r.topics, "topic")} · ${count(r.lessons, "lesson")} (${r.done} done, ${r.skipped} skipped) · ${count(r.docs, "document")}`,
      };
    default:
      throw new Error(`unknown server mode: ${mode}`);
  }
}
