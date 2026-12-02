import assert from "node:assert/strict";
import test from "node:test";
import { detectedFiles, formatFileList, report, summaryLines } from "../src/server/report.mjs";

const model = {
  docCount: 3,
  diagnostics: [
    { severity: "error", path: "a.json", message: "boom" },
    { severity: "warn", path: "b.md", message: "meh" },
  ],
  tree: [
    { type: "file", name: "README.md", path: "README.md" },
    { type: "dir", name: "guides", path: "guides", children: [{ type: "file", name: "install.md", path: "guides/install.md" }] },
    { type: "file", name: "today.md", path: "today.md" },
  ],
  views: [{
    lensLabel: "Issues", title: "Issues", path: "issues", noun: ["issue", "issues"],
    summary: { total: 2, done: 1, counts: { done: 1, ready: 1 } },
    nodes: [{ state: "done" }, { state: "ready" }],
  }],
};

test("detectedFiles lists every document in natural order and marks the opened one", () => {
  assert.deepEqual(detectedFiles(model, "#/doc/guides/install.md"), [
    { path: "guides/install.md", opened: true },
    { path: "README.md", opened: false },
    { path: "today.md", opened: false },
  ]);
});

test("detectedFiles marks nothing when the hash names no document", () => {
  assert.ok(detectedFiles(model, "").every((f) => !f.opened));
  assert.ok(detectedFiles(model, "#/issues/issues").every((f) => !f.opened));
});

test("formatFileList prints a plain list without colour when stdout is not a terminal", () => {
  const text = formatFileList(model, "#/doc/guides/install.md", { isTTY: false });
  assert.match(text, /^Files \(3 detected\)$/m);
  assert.match(text, /● guides\/install\.md  opened/);
  assert.match(text, /○ README\.md/);
  assert.doesNotMatch(text, /\u001b\[/);
});

test("summaryLines counts each view with its own noun and reports progress", () => {
  const [docs, issues] = summaryLines(model);
  assert.equal(docs, "3 documents");
  assert.match(issues, /Issues\s+Issues \(issues\): 2 issues · 1 done · 1 ready$/);
});

test("report counts errors so the CLI exits non-zero only on errors", () => {
  assert.deepEqual(report(model), { errors: 1, diagnostics: 2 });
});
