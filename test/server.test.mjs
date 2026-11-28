import assert from "node:assert/strict";
import http from "node:http";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequestHandler } from "../src/server/http.mjs";
import { selectServerMode } from "../src/server/mode.mjs";
import { lesson, makeLessons, makeWorkspace } from "./helpers.mjs";

async function listen(t, workspace, publicDir, mode = "context") {
  const nav = { order: ["issues", "glossary", "map"], hidden: ["map"], default: "issues" };
  const handler = createRequestHandler({
    policy: selectServerMode(mode, workspace),
    publicDir,
    clients: new Set(),
    getNav: async () => nav,
  });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(resolve);
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test("the viewer serves reads and refuses writes", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  const publicDir = await mkdtemp(path.join(os.tmpdir(), "leaf-public-"));
  t.after(() => rm(publicDir, { recursive: true, force: true }));
  const base = await listen(t, w.ws, publicDir);

  const tree = await fetch(`${base}/api/tree`);
  assert.equal(tree.status, 200);
  const treeBody = await tree.json();
  assert.equal(treeBody.mode, "context");
  assert.deepEqual(treeBody.nav, {
    order: ["issues", "glossary", "map"], hidden: ["map"], default: "issues",
  });
  assert.deepEqual(treeBody.map.moduleFiles.map(({ path, title }) => [path, title]), [["map/one.md", "One"]]);
  assert.equal(treeBody.issues[0].modulesPath, "issues/demo/modules.md");
  assert.equal(treeBody.issues[0].status, "pending");
  assert.deepEqual(treeBody.issues[0].blockedBy, []);

  const doc = await fetch(`${base}/api/doc?path=issues/demo/spec.md`);
  assert.equal(doc.status, 200);
  assert.match((await doc.json()).md, /Problem Statement/);
  const modules = await fetch(`${base}/api/doc?path=issues/demo/modules.md`);
  assert.equal(modules.status, 200);
  assert.match((await modules.json()).md, /^# Demo: modules/);

  for (const method of ["POST", "PATCH", "DELETE"]) {
    const res = await fetch(`${base}/api/tasks`, { method });
    assert.equal(res.status, 405, `${method} must be read-only`);
  }
});

test("workspace assets load, but reference checkouts stay private", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  await writeFile(path.join(w.issue, "diagram.png"), Buffer.from("89504e470d0a1a0a", "hex"));
  await writeFile(path.join(w.reference, "other", "figure.png"), Buffer.from("89504e470d0a1a0a", "hex"));
  const publicDir = await mkdtemp(path.join(os.tmpdir(), "leaf-public-"));
  t.after(() => rm(publicDir, { recursive: true, force: true }));
  const base = await listen(t, w.ws, publicDir);

  const asset = await fetch(`${base}/api/asset?path=issues/demo/diagram.png`);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("content-type"), "image/png");

  const blocked = await fetch(`${base}/api/asset?path=reference/other/figure.png`);
  assert.equal(blocked.status, 404);

  const doc = await fetch(`${base}/api/doc?path=reference/other/README.md`);
  assert.equal(doc.status, 404);
});

test("the viewer serves vendored KaTeX fonts", async (t) => {
  const w = await makeWorkspace();
  t.after(w.cleanup);
  const publicDir = await realpath(await mkdtemp(path.join(os.tmpdir(), "leaf-public-")));
  t.after(() => rm(publicDir, { recursive: true, force: true }));
  await mkdir(path.join(publicDir, "katex", "fonts"), { recursive: true });
  const body = Buffer.from("wOF2\0\0\0\0", "binary");
  await writeFile(path.join(publicDir, "katex", "fonts", "KaTeX_Main-Regular.woff2"), body);

  const base = await listen(t, w.ws, publicDir);
  const res = await fetch(`${base}/katex/fonts/KaTeX_Main-Regular.woff2`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "font/woff2");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), body);
});

test("Lessons uses the read-only routes and confines documents, diagrams, and roadmaps", async (t) => {
  const { root, lessonsRoot, put, roadmap } = await makeLessons(t);
  await put("learner.md", "# Learner\n");
  await put("python/intro/intro.md", "# Introduction\n");
  await put("python/intro/figure.svg", "<svg/>");
  await roadmap("python", [lesson("intro", "done")]);
  await writeFile(path.join(root, "outside.md"), "# Outside\n");
  await writeFile(path.join(root, "outside.svg"), "<svg/>");
  for (const ext of ["md", "svg"]) {
    await symlink(path.join(root, `outside.${ext}`), path.join(lessonsRoot, `linked.${ext}`));
  }
  const base = await listen(t, lessonsRoot, lessonsRoot, "lessons");
  const read = (route, rel, opts) => fetch(`${base}/api/${route}?${new URLSearchParams({ path: rel })}`, opts);

  const response = await fetch(`${base}/api/tree`);
  assert.equal(response.status, 200);
  const tree = await response.json();
  assert.equal(tree.mode, "lessons");
  assert.equal(tree.nav, undefined);
  assert.equal(tree.learner.path, "learner.md");
  assert.deepEqual(tree.files.map(({ path }) => path), ["learner.md", "python/intro/intro.md"]);
  assert.deepEqual(tree.topics, [{
    slug: "python", title: "python roadmap", goal: "Master this topic", roadmapPath: "python/roadmap.json",
    progress: { done: 1, skipped: 0, total: 1 }, lessons: [{
      ...lesson("intro", "done"), state: "done", path: "python/intro/intro.md",
    }], others: [],
  }]);
  assert.deepEqual(tree.diagnostics, []);

  const doc = await read("doc", "python/intro/intro.md");
  assert.equal(doc.status, 200);
  assert.equal((await doc.json()).md, "# Introduction\n");
  assert.equal(await (await read("raw", "learner.md")).text(), "# Learner\n");
  const svg = await read("asset", "python/intro/figure.svg", { method: "HEAD" });
  assert.equal(svg.status, 200);
  assert.equal(svg.headers.get("content-type"), "image/svg+xml");
  assert.equal(await svg.text(), "");
  const json = await read("asset", "python/roadmap.json");
  assert.match(json.headers.get("content-type"), /^application\/json/);
  assert.equal((await json.json()).lessons[0].status, "done");
  assert.equal((await read("doc", "python/roadmap.json")).status, 404);

  for (const rel of ["../outside.md", "linked.md", path.join(root, "outside.md")]) {
    assert.equal((await read("doc", rel)).status, 404, rel);
    assert.equal((await read("raw", rel)).status, 404, rel);
  }
  for (const rel of ["../outside.svg", "linked.svg", path.join(root, "outside.svg")]) {
    assert.equal((await read("asset", rel)).status, 404, rel);
  }
  assert.equal((await read("asset", "python/roadmap.json", { method: "PUT" })).status, 405);
});
