import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseModuleFile } from "../src/lib/scanners/workspace/module-file.mjs";
import { contextConfig } from "../src/lib/config/context.mjs";
import { scanWorkspace } from "../src/lib/scanners/workspace/scan.mjs";
import { readDoc, resolveDoc } from "../src/lib/scanners/workspace/filesystem.mjs";
import { makeWorkspace, MODULES_MD, SPEC_MD } from "./helpers.mjs";

test("scanWorkspace builds the page model from issue specs and companion documents", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await writeFile(path.join(w.issue, "research.md"), "# Research\n");

  const tree = await scanWorkspace(w.ws, contextConfig);
  assert.equal(tree.ok, true);
  assert.equal(tree.mode, "context");
  assert.equal(tree.root, w.ws);
  assert.deepEqual(tree.glossary, {
    exists: true,
    path: "GLOSSARY.md",
    title: "Glossary",
    headings: ["Workspace", "Issue"],
  });
  assert.deepEqual(tree.map.moduleFiles.map((r) => r.slug), ["one"]);
  assert.deepEqual(tree.map.moduleFiles[0].files, ["src/one.mjs"]);
  assert.equal(tree.map.moduleFiles[0].type, "feat");
  assert.equal(tree.map.moduleFiles[0].title, "One");

  assert.equal(tree.files.name, path.basename(w.ws));
  assert.equal(tree.files.path, "");
  assert.deepEqual(tree.files.children.map((n) => [n.type, n.path]), [
    ["file", "GLOSSARY.md"], ["dir", "issues"], ["dir", "map"],
  ], "reference/ must stay out of the Overview tree");

  assert.deepEqual(tree.issues, [{
    slug: "demo", title: "Demo", path: "issues/demo",
    specPath: "issues/demo/spec.md", modulesPath: "issues/demo/modules.md", researchPath: "issues/demo/research.md",
    specHeadings: ["Demo", "Problem Statement", "Solution", "Scenarios", "Implementation Decisions", "Constraints", "Out of Scope", "Verification"],
    status: "pending", statusRaw: "pending", blockedBy: [], blockersValid: true,
  }]);
  assert.deepEqual(tree.diagnostics, []);
});

async function writeIssue(ws, slug, { title = slug, status = "pending", blockers = "None" } = {}) {
  const dir = path.join(ws, "issues", slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "spec.md"), SPEC_MD.replace("# Demo", `# ${title}`)
    .replace("Status: pending", `Status: ${status}`).replace("Blocked by: None", `Blocked by: ${blockers}`));
  await writeFile(path.join(dir, "modules.md"), MODULES_MD);
}

test("issue titles, statuses, and comma-separated blockers come from the spec header", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await writeIssue(w.ws, "write-schema", { title: "Write a schema", status: "done" });
  await writeIssue(w.ws, "add-route", { title: "Add the route", status: "in-progress", blockers: "write-schema, demo" });
  await writeIssue(w.ws, "skip-this", { status: "dropped" });
  const tree = await scanWorkspace(w.ws, contextConfig);
  assert.deepEqual(tree.issues.map(({ slug, title, status, blockedBy }) => [slug, title, status, blockedBy]), [
    ["add-route", "Add the route", "in-progress", ["write-schema", "demo"]],
    ["demo", "Demo", "pending", []],
    ["skip-this", "skip-this", "dropped", []],
    ["write-schema", "Write a schema", "done", []],
  ]);
  assert.deepEqual(tree.diagnostics, []);
});

test("the scanner diagnoses missing issue specs and cycles in workspace-wide blockers", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await mkdir(path.join(w.ws, "issues", "research-only"));
  await writeFile(path.join(w.ws, "issues/research-only/research.md"), "# Investigate\n");
  await writeIssue(w.ws, "bad-blocker", { blockers: "missing, research-only" });
  await writeIssue(w.ws, "cycle-a", { blockers: "cycle-b" });
  await writeIssue(w.ws, "cycle-b", { blockers: "cycle-a" });
  await writeIssue(w.ws, "self", { blockers: "self" });
  const tree = await scanWorkspace(w.ws, contextConfig);
  const incomplete = tree.issues.find(({ slug }) => slug === "research-only");
  assert.equal(incomplete.specPath, null);
  assert.equal(incomplete.modulesPath, null);
  assert.equal(incomplete.researchPath, "issues/research-only/research.md");
  assert.equal(incomplete.status, "unknown");
  const errors = tree.diagnostics.filter(({ severity }) => severity === "error");
  assert.deepEqual(errors.map(({ path }) => path), [
    "issues/bad-blocker/spec.md", "issues/bad-blocker/spec.md", "issues/cycle-b/spec.md", "issues/self/spec.md",
  ]);
  for (const [i, text] of ['"missing"', '"research-only"', "cycle-a → cycle-b → cycle-a", "self → self"].entries()) {
    assert.ok(errors[i].message.includes(text));
  }
  assert.ok(tree.diagnostics.some(({ message }) => message.includes("no readable spec.md")));
  assert.ok(tree.diagnostics.some(({ message }) => message.includes("no readable modules.md")));
});

test("invalid spec metadata is diagnosed without treating body examples as metadata", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await writeFile(path.join(w.issue, "spec.md"), SPEC_MD.replace("Status: pending", "Status: someday")
    .replace("Blocked by: None", "Blocked by: #01, 02").replace("## Scenarios", "### Scenarios")
    + "\nStatus: done\nBlocked by: None\n");
  const tree = await scanWorkspace(w.ws, contextConfig);
  const [issue] = tree.issues;
  assert.equal(issue.status, "unknown");
  assert.equal(issue.statusRaw, "someday");
  assert.deepEqual(issue.blockedBy, []);
  assert.equal(issue.blockersValid, false);
  assert.deepEqual(tree.diagnostics.map(({ severity, message }) => [severity, message.split(":")[0]]), [
    ["error", "spec needs one Status line"],
    ["error", "spec needs one Blocked by line"],
    ["warn", 'spec is missing "## Scenarios"'],
  ]);
});

test("parseModuleFile reads the limited front matter and the rules", () => {
  const moduleFile = parseModuleFile(`---
type: refactor
files:
  - src/payments/
  - config/payment.json
since: abc123f
---
# Payment processing

## Constraints
- Never log card numbers: protects sensitive data.

## Architecture
The service delegates processing to providers.

## Violations
- 9f2c1ab src/payments/retry.py: reuses the charge id; breaks "Retries are idempotent".
`);
  assert.deepEqual(moduleFile.problems, []);
  assert.equal(moduleFile.type, "refactor");
  assert.equal(moduleFile.since, "abc123f");
  assert.deepEqual(moduleFile.files, ["src/payments/", "config/payment.json"]);
  assert.equal(moduleFile.title, "Payment processing");
  assert.deepEqual(moduleFile.constraints, ["Never log card numbers: protects sensitive data."]);
  assert.equal(moduleFile.hasArchitecture, true);
  assert.equal(moduleFile.violations.length, 1);
});

test("a module file without front matter warns and still renders", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await writeFile(path.join(w.ws, "map", "loose.md"), "# Loose\n\n## Constraints\n\n- One.\n");

  const tree = await scanWorkspace(w.ws, contextConfig);
  const diag = tree.diagnostics.find((d) => d.path === "map/loose.md");
  assert.ok(diag);
  assert.equal(diag.severity, "warn");
  assert.match(diag.message, /front matter/);
  assert.equal(tree.map.moduleFiles.length, 2);
});

test("readDoc stays inside the workspace and out of reference", async (t) => {
  const w = await makeWorkspace();
  const outside = await mkdtemp(path.join(os.tmpdir(), "leaf-outside-"));
  t.after(async () => {
    await w.cleanup();
    await rm(outside, { recursive: true, force: true });
  });
  await writeFile(path.join(outside, "secret.md"), "# Secret\n");

  const { referenceDirectory } = contextConfig;
  const doc = await readDoc(w.ws, "GLOSSARY.md", referenceDirectory);
  assert.ok(doc.md.startsWith("# Glossary"));
  assert.equal(await resolveDoc(w.ws, path.join(outside, "secret.md"), referenceDirectory), null);
  assert.equal(await resolveDoc(w.ws, "../secret.md", referenceDirectory), null);
  assert.equal(await resolveDoc(w.ws, "/etc/passwd", referenceDirectory), null);
  assert.equal(await resolveDoc(w.ws, "issues/demo/spec.md", referenceDirectory) !== null, true);
  assert.equal(await resolveDoc(w.ws, "issues/demo/spec.txt", referenceDirectory), null);
  assert.equal(await resolveDoc(w.ws, "reference/other/README.md", referenceDirectory), null);
  assert.equal(await readDoc(w.ws, "nope.md", referenceDirectory), null);
});

test("the workspace scanner gets its layout names from configuration", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  const layout = {
    glossaryPath: "TERMS.md",
    mapDirectory: "project-map",
    issuesDirectory: "work",
    referenceDirectory: "checkouts",
  };
  for (const [key, name] of Object.entries(layout)) {
    await rename(path.join(w.ws, contextConfig[key]), path.join(w.ws, name));
  }

  layout.issueFiles = { spec: "plan.md", modules: "changes.md", research: "notes.md" };
  const issue = path.join(w.ws, layout.issuesDirectory, "demo");
  await rename(path.join(issue, "spec.md"), path.join(issue, layout.issueFiles.spec));
  await rename(path.join(issue, "modules.md"), path.join(issue, layout.issueFiles.modules));
  await writeFile(path.join(issue, layout.issueFiles.research), "# Notes\n");

  const tree = await scanWorkspace(w.ws, layout);
  assert.equal(tree.glossary.path, "TERMS.md");
  assert.equal(tree.glossary.exists, true);
  assert.equal(tree.map.path, "project-map");
  assert.deepEqual(tree.map.moduleFiles.map(({ slug, path }) => [slug, path]), [["one", "project-map/one.md"]]);
  assert.equal(tree.issues[0].specPath, "work/demo/plan.md");
  assert.equal(tree.issues[0].modulesPath, "work/demo/changes.md");
  assert.equal(tree.issues[0].researchPath, "work/demo/notes.md");
  assert.deepEqual(tree.diagnostics, []);
  assert.ok(!tree.files.children.some(({ path }) => path === "checkouts"));
  assert.equal(await readDoc(w.ws, "checkouts/other/README.md", layout.referenceDirectory), null);
});
