import assert from "node:assert/strict";
import test from "node:test";
import { readLessonsHash } from "../public/js/lessons/routes.js";
import { roadmapForEntry, roadmapNodes } from "../public/js/lessons/graph.js";

const lesson = (slug, status, state, requires = [], path = null) => ({
  slug, status, state, requires, path, title: slug, objective: `Learn ${slug}.`,
});
const current = lesson("z-last", "done", "done", [], "topic/z-last/z-last.md");
const extra = { ...lesson("extra", "planned", "ready"), path: "topic/extra/extra.md" };
const topic = {
  slug: "topic", title: "A topic", others: [extra], lessons: [
    current,
    lesson("skip-me", "skipped", "skipped", ["z-last"]),
    lesson("a-first", "planned", "ready", ["z-last", "skip-me"]),
    lesson("next-up", "planned", "waiting", ["a-first"]),
  ],
};
const emptyTopic = { ...topic, slug: "empty", lessons: [], others: [] };
const entry = (suffix) => readLessonsHash({ topics: [topic, emptyTopic] }, `#/lessons/${suffix}`).entry;

test("roadmaps are available on pathless topic landings and their roadmap articles only", () => {
  assert.equal(entry("topic").path, undefined);
  assert.equal(roadmapForEntry(entry("topic")), topic);
  assert.equal(roadmapForEntry(entry("topic/z-last")), topic);
  assert.equal(roadmapForEntry(entry("topic/extra")), null);
  assert.equal(roadmapForEntry(entry("empty")), null);
});

test("roadmap graph input preserves slug order and both ways to satisfy a prerequisite", () => {
  const { nodes, presentation } = roadmapNodes(topic);
  assert.deepEqual(nodes.map(({ id, order }) => [id, order]), [["z-last", 0], ["skip-me", 1], ["a-first", 2], ["next-up", 3]]);
  assert.deepEqual(nodes[2].dependencies, [{ id: "z-last", satisfied: true }, { id: "skip-me", satisfied: true }]);
  assert.deepEqual(nodes[3].dependencies, [{ id: "a-first", satisfied: false }]);
  assert.equal(presentation.get("skip-me").label, "Skipped");
  assert.equal(presentation.get("a-first").objective, "Learn a-first.");
  assert.equal(presentation.get("a-first").completionId, "lesson:topic/a-first");
});
