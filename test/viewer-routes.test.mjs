import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { entryForTab, hashForEntry, hashForPath, readHash } from "../public/js/routing/hash.js";
import { S } from "../public/js/state.js";
import { resolveTarget } from "../src/cli/target.mjs";
import { scanDocs } from "../src/lib/scanners/docs.mjs";
import { contextConfig } from "../src/lib/config/context.mjs";
import { scanWorkspace } from "../src/lib/scanners/workspace/scan.mjs";
import { makeWorkspace, MODULES_MD, SPEC_MD } from "./helpers.mjs";

test("inside Context, the Issues landing is a graph and issue documents have shareable routes", async (t) => {
  const { ws, issue, cleanup } = await makeWorkspace();
  t.after(cleanup);
  t.after(() => { S.tree = null; });
  await mkdir(path.join(ws, "map", "a module"));
  await writeFile(path.join(ws, "map", "a module", "module #1.md"), "# Module\n");
  await writeFile(path.join(issue, "research.md"), "# Findings\n");
  await mkdir(path.join(issue, "tasks"));
  const oldTask = "issues/demo/tasks/old-task.md";
  await writeFile(path.join(ws, oldTask), "# 02: Old task\n\nStatus: done\nBlocked by: None\n");
  const specLess = "issues/modules only #2";
  await mkdir(path.join(ws, specLess));
  await writeFile(path.join(ws, specLess, "modules.md"), MODULES_MD);
  S.tree = await scanWorkspace(ws, contextConfig);

  for (const [file, route, kind] of [
    ["map/a module/module #1.md", "#/map/a%20module/module%20%231", "module-file"],
    ["issues/demo/spec.md", "#/issues/demo", "spec"],
    ["issues/demo/modules.md", "#/issues/demo/modules", "modules"],
    ["issues/demo/research.md", "#/issues/demo/research", "research"],
    [`${specLess}/modules.md`, "#/issues/modules%20only%20%232/modules", "modules"],
    [oldTask, `#/overview/${oldTask}`, "doc"],
  ]) {
    const { entry } = readHash(route);
    assert.equal(entry.path, file);
    assert.equal(entry.kind, kind);
    assert.equal(hashForEntry(entry), route);
    assert.equal(hashForPath(file), route);
  }
  assert.equal(readHash("#/issues/demo").entry.title, "Demo");
  const landing = entryForTab("issues");
  assert.equal(landing.kind, "issues-overview");
  assert.equal(landing.path, undefined);
  assert.equal(hashForEntry(landing), "#/issues");
  for (const route of [
    "#/issues", "#/issues/demo/02", "#/issues/demo/modules/extra", "#/issues/absent",
    "#/issues/modules%20only%20%232", "#/issues/modules%20only%20%232/research",
  ]) {
    assert.deepEqual(readHash(route), { tab: "issues", entry: landing });
  }
});

test("issue routes use the document paths supplied by the tree", async (t) => {
  const { ws, cleanup } = await makeWorkspace();
  t.after(cleanup);
  t.after(() => { S.tree = null; });
  const layout = { ...contextConfig, issuesDirectory: "work", issueFiles: {
    spec: "proposal.md", modules: "code-map.md", research: "findings.md",
  } };
  const dir = path.join(ws, "work", "new-issue");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "proposal.md"), SPEC_MD);
  await writeFile(path.join(dir, "code-map.md"), MODULES_MD);
  S.tree = await scanWorkspace(ws, layout);
  assert.equal(readHash("#/issues/new-issue").entry.path, "work/new-issue/proposal.md");
  assert.equal(readHash("#/issues/new-issue/modules").entry.path, "work/new-issue/code-map.md");
});

test("library URLs distinguish an encoded document path from a section landing", async (t) => {
  const { root, cleanup } = await makeWorkspace();
  t.after(cleanup);
  t.after(() => { S.tree = null; });
  await mkdir(path.join(root, "a guide"));
  await writeFile(path.join(root, "a guide", "01 #start.markdown"), "# Start\n");
  S.tree = await scanDocs(root);

  const rel = "a guide/01 #start.markdown";
  const route = "#/docs/a%20guide/01%20%23start.markdown";
  assert.equal(hashForPath(rel), route);
  assert.equal(readHash(route).entry.path, rel);
  assert.equal(readHash("#/docs/a%20guide").entry.path, rel);
  assert.equal(readHash("#/docs").entry.path, rel);
  assert.equal(readHash("#/docs/missing.md"), null);

  const target = await resolveTarget(path.join(root, rel));
  S.tree = await scanDocs(target.root);
  assert.equal(target.route, "#/docs/01%20%23start.markdown");
  assert.equal(readHash(target.route).entry.path, "01 #start.markdown");
});
