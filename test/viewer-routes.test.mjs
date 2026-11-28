import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { hashForEntry, hashForPath, readHash } from "../public/js/routing/hash.js";
import { S } from "../public/js/state.js";
import { resolveTarget } from "../src/cli/target.mjs";
import { scanDocs } from "../src/lib/scanners/docs.mjs";
import { contextConfig } from "../src/lib/config/context.mjs";
import { scanWorkspace } from "../src/lib/scanners/workspace/scan.mjs";
import { makeWorkspace, writeTask } from "./helpers.mjs";

test("inside Context, nested records and numbered tasks keep their browser routes", async (t) => {
  const { ws, tasks, cleanup } = await makeWorkspace();
  t.after(cleanup);
  t.after(() => { S.tree = null; });
  await mkdir(path.join(ws, "map", "a module"));
  await writeFile(path.join(ws, "map", "a module", "record #1.md"), "# Record\n");
  await writeTask(tasks, 2, "Choose me");
  S.tree = await scanWorkspace(ws, contextConfig);

  for (const [file, route] of [
    ["map/a module/record #1.md", "#/map/a%20module/record%20%231"],
    ["issues/demo/tasks/choose-me.md", "#/issues/demo/2"],
  ]) {
    const { entry } = readHash(route);
    assert.equal(entry.path, file);
    assert.equal(hashForEntry(entry), route);
    assert.equal(hashForPath(file), route);
  }
  assert.deepEqual(readHash("#/issues"), { tab: "issues", entry: null });
  assert.equal(readHash("#/issues/demo/02").entry.task.n, 2);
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
