import assert from "node:assert/strict";
import { mkdir, symlink, truncate, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { scanDocs } from "../src/lib/scanners/docs.mjs";
import { contextConfig } from "../src/lib/config/context.mjs";
import { scanWorkspace } from "../src/lib/scanners/workspace/scan.mjs";
import { makeWorkspace } from "./helpers.mjs";

function filePaths(nodes) {
  return nodes.flatMap((node) => node.type === "file" ? [node.path] : filePaths(node.children));
}

test("library and Context discovery share traversal but keep their own filters and diagnostics", async (t) => {
  const { ws, cleanup } = await makeWorkspace();
  t.after(cleanup);
  const guides = path.join(ws, "guides");
  await mkdir(guides);
  for (const name of ["index.markdown", "note.md", "large.md", ".hidden.md"]) {
    await writeFile(path.join(guides, name), "# Note\n");
  }
  await truncate(path.join(guides, "large.md"), 2 * 1024 * 1024 + 1);
  await symlink(path.join(guides, "note.md"), path.join(guides, "alias.md"));
  const atLimit = path.join(ws, ...Array(12).fill("folder"));
  const beyondLimit = path.join(atLimit, "too-deep");
  await mkdir(beyondLimit, { recursive: true });
  await writeFile(path.join(atLimit, "visible.md"), "# Visible\n");
  await writeFile(path.join(beyondLimit, "invisible.md"), "# Invisible\n");

  const docs = await scanDocs(ws);
  const section = docs.sections.find(({ key }) => key === "guides");
  assert.equal(section.firstPath, "guides/index.markdown");
  assert.equal(section.count, 2);
  assert.deepEqual(filePaths(section.tree), ["guides/index.markdown", "guides/note.md"]);
  assert.equal(docs.sections.find(({ key }) => key === "reference").firstPath, "reference/other/README.md");
  assert.deepEqual(filePaths(docs.sections.find(({ key }) => key === "folder").tree), [
    `${Array(12).fill("folder").join("/")}/visible.md`,
  ]);
  assert.deepEqual(docs.diagnostics.map(({ severity, path }) => [severity, path]), [
    ["warn", "guides/large.md"], ["warn", "."],
  ]);

  const context = await scanWorkspace(ws, contextConfig);
  assert.equal(context.files.truncated, true);
  assert.equal(context.files.count, 5);
  assert.deepEqual(filePaths(context.files.children.find(({ name }) => name === "guides").children), ["guides/note.md"]);
  assert.equal(context.files.children.some(({ name }) => name === "reference"), false);
  assert.deepEqual(context.diagnostics, []);
});
