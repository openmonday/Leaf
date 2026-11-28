import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveTarget } from "../src/cli/target.mjs";

async function makeRoot(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "leaf-target-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const folder = (mode, root) => ({ mode, root, route: null, file: false });

test("only the explicit folder name selects a special view, even without markers", async (t) => {
  const root = await makeRoot(t);
  for (const dir of [".context", ".lessons", ".lesson", ".notes", "notes/issues"]) {
    await mkdir(path.join(root, dir), { recursive: true });
  }
  await writeFile(path.join(root, "notes/GLOSSARY.md"), "# Just Markdown");

  assert.deepEqual(await resolveTarget(".context", root), folder("context", path.join(root, ".context")));
  assert.deepEqual(await resolveTarget(".lessons/", root), folder("lessons", path.join(root, ".lessons")));
  assert.deepEqual(await resolveTarget(undefined, root), folder("docs", root));
  assert.deepEqual(await resolveTarget(".", path.join(root, ".context")), folder("context", path.join(root, ".context")));
  for (const dir of [".lesson", ".notes", "notes"]) {
    assert.deepEqual(await resolveTarget(dir, root), folder("docs", path.join(root, dir)));
  }
});

test("normal descendants stay libraries; exactly named folders work at any depth", async (t) => {
  const root = await makeRoot(t);
  const dirs = [".context/issues/demo", ".lessons/python/intro", ".context/reference/other/.lessons", ".lessons/python/.context"];
  for (const dir of dirs) await mkdir(path.join(root, dir), { recursive: true });
  for (const [dir, mode] of [[dirs[0], "docs"], [dirs[1], "docs"], [dirs[2], "lessons"], [dirs[3], "context"]]) {
    assert.deepEqual(await resolveTarget(dir, root), folder(mode, path.join(root, dir)));
  }
});

test("Markdown files always open as documents in a library rooted at their parent", async (t) => {
  const root = await makeRoot(t);
  for (const [dir, name, encoded] of [
    [".context", "GLOSSARY.md", "GLOSSARY.md"],
    [".context/issues/demo/tasks", "fix.md", "fix.md"],
    [".lessons", "learner.md", "learner.md"],
    [".lessons/python/loops", "loops.md", "loops.md"],
    ["notes", "a # b.markdown", "a%20%23%20b.markdown"],
  ]) {
    const parent = path.join(root, dir);
    await mkdir(parent, { recursive: true });
    await writeFile(path.join(parent, name), "# Just Markdown");
    assert.deepEqual(await resolveTarget(path.join(dir, name), root), {
      mode: "docs", root: parent, route: `#/docs/${encoded}`, file: true,
    });
  }
});

test("symlink targets are classified by the name the user opens", async (t) => {
  const root = await makeRoot(t);
  for (const dir of [".context", "ordinary"]) await mkdir(path.join(root, dir));
  await symlink(path.join(root, ".context"), path.join(root, "alias"), "dir");
  await symlink(path.join(root, "ordinary"), path.join(root, ".lessons"), "dir");
  assert.deepEqual(await resolveTarget("alias", root), folder("docs", path.join(root, "alias")));
  assert.deepEqual(await resolveTarget(".lessons", root), folder("lessons", path.join(root, ".lessons")));
});

test("missing paths and non-Markdown files produce readable errors", async (t) => {
  const root = await makeRoot(t);
  await mkdir(path.join(root, ".lessons"));
  for (const file of [".context", "README.txt", ".lessons/roadmap.json"]) {
    await writeFile(path.join(root, file), "");
    await assert.rejects(resolveTarget(file, root), /not a Markdown file/);
  }
  await assert.rejects(resolveTarget("missing.md", root), /no such file or folder/);
});
