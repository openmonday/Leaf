import assert from "node:assert/strict";
import test from "node:test";
import { href, parseHash } from "../public/js/router.js";

test("the hash names the view on screen, so every view is bookmarkable", () => {
  assert.deepEqual(parseHash(""), { name: "overview" });
  assert.deepEqual(parseHash("#/"), { name: "overview" });
  assert.deepEqual(parseHash("#/doc/guides/install.md"), { name: "doc", path: "guides/install.md" });
  assert.deepEqual(parseHash("#/issues"), { name: "lens", lens: "issues" });
  assert.deepEqual(parseHash("#/plans/python?v=list"), {
    name: "view", lens: "plans", slug: "python", node: null, mode: "list",
  });
  assert.deepEqual(parseHash("#/plans/python/loops"), {
    name: "view", lens: "plans", slug: "python", node: "loops", mode: null,
  });
});

test("encoded document paths round-trip through href and parseHash", () => {
  const path = "notes/a # b.md";
  assert.equal(href.doc(path), "#/doc/notes/a%20%23%20b.md");
  assert.deepEqual(parseHash(href.doc(path)), { name: "doc", path });
});

test("view links keep the node and presentation", () => {
  const view = { lens: "issues", slug: "issues" };
  assert.equal(href.view(view, "demo", "graph"), "#/issues/issues/demo?v=graph");
  assert.equal(href.view(view), "#/issues/issues");
});
