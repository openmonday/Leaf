import assert from "node:assert/strict";
import test from "node:test";
import { issueGraph } from "../public/js/context/graph.js";
import { finishedIssues } from "../public/js/context/issues.js";
import { treeSignature } from "../public/js/tree-signature.js";

const issue = (slug, status, blockedBy = [], extra = {}) => ({
  slug, title: slug, specPath: `issues/${slug}/spec.md`, status, blockedBy, ...extra,
});

test("workspace graph uses slug blockers and only done issues satisfy them", () => {
  const issues = [
    issue("set-up", "done"),
    issue("obsolete", "dropped"),
    issue("next", "pending", ["set-up"]),
    issue("held", "pending", ["set-up", "obsolete", "missing"]),
    issue("started", "in-progress", ["held"]),
    issue("no-spec", "unknown", [], { specPath: null }),
    issue("invalid-blockers", "pending", [], { blockersValid: false }),
  ];
  const { nodes, presentation } = issueGraph(issues);
  assert.deepEqual(nodes.map(({ id, order }) => [id, order]), issues.map(({ slug }, order) => [slug, order]));
  assert.deepEqual(nodes[2].dependencies, [{ id: "set-up", satisfied: true }]);
  assert.deepEqual(nodes[3].dependencies, [
    { id: "set-up", satisfied: true }, { id: "obsolete", satisfied: false }, { id: "missing", satisfied: false },
  ]);
  assert.deepEqual([...presentation.values()].map(({ kind }) => kind), [
    "done", "dropped", "ready", "waiting", "active", "unknown", "unknown",
  ]);
  assert.equal(presentation.get("held").listLabel, "Waiting on obsolete, missing");
  assert.equal(presentation.get("next").path, "issues/next/spec.md");
  assert.equal(presentation.get("no-spec").path, null);
  assert.match(presentation.get("no-spec").spoken, /No spec available/);
});

test("issue refresh notices status, blocker validity, companion documents, and diagnostics", () => {
  const done = issue("already-done", "done");
  const pending = issue("newly-done", "pending");
  const before = { mode: "context", issues: [done, pending] };
  const signature = treeSignature(before);
  for (const change of [{ status: "done" }, { blockersValid: false }, { modulesPath: "issues/newly-done/modules.md" }]) {
    assert.notEqual(treeSignature({ ...before, issues: [done, { ...pending, ...change }] }), signature);
  }
  assert.notEqual(treeSignature({ ...before, diagnostics: [{ path: pending.specPath, message: "Invalid issue" }] }), signature);

  const newlyDone = { ...pending, status: "done" };
  const after = { mode: "context", issues: [newlyDone, done, issue("brand-new", "done")] };
  assert.deepEqual(finishedIssues(before, after), [newlyDone]);
  assert.deepEqual(finishedIssues(null, after), []);
  assert.equal(issueGraph(after.issues).presentation.get("newly-done").completionId, "issue:newly-done");
});
