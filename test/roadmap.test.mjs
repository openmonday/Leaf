import assert from "node:assert/strict";
import test from "node:test";
import { parseRoadmap } from "../src/lib/roadmap/parse.mjs";

const lesson = (slug, status, requires = []) => ({ slug, title: slug, objective: `Learn ${slug}`, status, requires });

test("the shared roadmap parser uses supplied article metadata without reading files", () => {
  const json = JSON.stringify({
    title: "Iteration", goal: "Learn iteration",
    lessons: [lesson("intro", "done"), lesson("loops", "planned", ["intro"])],
  });
  const articles = new Map([["intro", { path: "custom/intro.md" }]]);
  const diagnostics = [];
  const roadmap = parseRoadmap(json, articles, "custom/plan.json", diagnostics);

  assert.deepEqual(roadmap.lessons.map(({ slug, state, path }) => [slug, state, path]), [
    ["intro", "done", "custom/intro.md"],
    ["loops", "ready", null],
  ]);
  assert.deepEqual(diagnostics, []);
});
