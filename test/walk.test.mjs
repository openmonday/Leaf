import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { walk } from "../src/core/walk.mjs";
import { makeFolder } from "./helpers.mjs";

const names = (nodes) => nodes.map((n) => (n.type === "dir" ? `${n.name}/` : n.name));

test("walk builds a sorted tree of Markdown and collects JSON candidates", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("README.md", "# Readme\n");
  await f.put("plan/roadmap.json", "{}");
  await f.put("plan/notes.txt", "ignored");
  const { tree, md, json } = await walk(f.root);

  // plan/ holds only JSON and a .txt file, so it has no documents to show in the tree.
  assert.deepEqual(names(tree), ["README.md", "GLOSSARY.md", "issues/", "map/", "notes/"]);
  assert.ok(md.some((d) => d.path === "issues/demo/spec.md"));
  assert.ok(!md.some((d) => d.path.endsWith(".txt")));
  assert.deepEqual(json.map((j) => j.path), ["plan/roadmap.json"]);
});

test("walk skips dependency folders, noisy JSON, and nested repositories", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("node_modules/pkg/README.md", "# Dep\n");
  await f.put("package.json", "{}");
  await mkdir(path.join(f.root, "vendor-project", ".git"), { recursive: true });
  await writeFile(path.join(f.root, "vendor-project", "notes.md"), "# Not ours\n");
  const { tree, md, json } = await walk(f.root);

  assert.ok(!md.some((d) => d.path.startsWith("node_modules/")));
  assert.ok(!md.some((d) => d.path.startsWith("vendor-project/")));
  assert.ok(!json.some((j) => j.path === "package.json"));
  assert.ok(!names(tree).includes("node_modules/"));
});

test("walk keeps dot-folders, because tools store their state there", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put(".ir/issues/a/spec.md", "# A\n\nStatus: pending\nBlocked by: None\n");
  const { md } = await walk(f.root);
  assert.ok(md.some((d) => d.path === ".ir/issues/a/spec.md"));
});
