import assert from "node:assert/strict";
import test from "node:test";
import { finishedLessons } from "../public/js/lessons/progress.js";

const lesson = (slug, status) => ({ slug, status, title: slug, path: null });
const topic = (slug, ...lessons) => ({ slug, lessons });
const tree = (...topics) => ({ mode: "lessons", topics });

test("only a known, existing lesson transition to done notifies, even without a file", () => {
  const before = tree(topic("python", lesson("start", "planned"), lesson("legacy", "skipped"), lesson("odd", "unknown"), lesson("old", "done")));
  const after = tree(topic("python", ...["legacy", "start", "odd", "old", "new"].map((slug) => lesson(slug, "done"))));
  assert.deepEqual(finishedLessons(before, after), [
    { id: "lesson:python/legacy", title: "legacy" },
    { id: "lesson:python/start", title: "start" },
  ]);
});

test("initial, recovered and same-slug entries from different topics do not notify", () => {
  const after = tree(topic("python", lesson("start", "done")));
  assert.deepEqual(finishedLessons(null, after), []);
  assert.deepEqual(finishedLessons(tree(topic("python")), after), []);
  assert.deepEqual(finishedLessons(tree(topic("other", lesson("start", "planned"))), after), []);
});
