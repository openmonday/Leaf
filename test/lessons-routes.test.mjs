import assert from "node:assert/strict";
import test from "node:test";
import { isLessonsPage, lessonsHashForEntry, readLessonsHash } from "../public/js/lessons/routes.js";
import { S } from "../public/js/state.js";
import { hashForPath } from "../public/js/routing/hash.js";

const file = (path, title) => ({ path, title });
const intro = { slug: "intro", ...file("python/intro/intro.md", "Introduction") };
const unwritten = { slug: "advanced", path: null, title: "Advanced" };
const extra = { slug: "extra", ...file("python/extra/extra.md", "Extra lesson") };
const alpha = { slug: "alpha", ...file("learner/alpha/alpha.md", "Alpha") };
const beta = { slug: "beta", ...file("learner/beta/beta.md", "Beta") };
const learner = file("learner.md", "The learner");
const tree = {
  mode: "lessons",
  learner,
  topics: [
    { slug: "empty", title: "Empty", lessons: [], others: [] },
    { slug: "future", title: "Future", lessons: [unwritten], others: [] },
    { slug: "learner", title: "Learner", roadmapPath: "learner/roadmap.json", lessons: [], others: [alpha, beta] },
    { slug: "python", title: "Python", lessons: [intro, unwritten], others: [extra] },
  ],
  // Flat document order differs from canonical lesson order.
  files: [learner, beta, alpha, intro, extra, file("python/intro/cheat sheet.md", "Cheat sheet")],
};
const route = (hash) => readLessonsHash(tree, hash).entry;

test("Overview and roadmap topics are tree pages, even with no written lessons", () => {
  for (const [hash, title] of [
    ["#/lessons", "Overview"], ["#/lessons/python", "Python"], ["#/lessons/future", "Future"],
    ["#/lessons/empty", "Empty"],
  ]) {
    const entry = route(hash);
    assert.equal(entry.title, title);
    assert.equal(isLessonsPage(entry), true);
    assert.equal(entry.path, undefined);
    assert.equal(lessonsHashForEntry(entry), hash);
  }
});

test("topic with no usable roadmap opens its first canonical article without losing its hash", () => {
  const hash = "#/lessons/learner";
  const entry = route(hash);
  assert.equal(isLessonsPage(entry), false);
  assert.equal(entry.path, alpha.path);
  assert.equal(lessonsHashForEntry(entry), hash);
  assert.equal(lessonsHashForEntry(route("#/lessons/learner/alpha")), "#/lessons/learner/alpha");
});

test("roadmap, other lesson, learner profile and loose document links resolve", () => {
  for (const [hash, path] of [
    ["#/lessons/python/intro", intro.path], ["#/lessons/python/extra", extra.path],
    ["#/lessons/learner.md", learner.path], ["#/docs/python/intro/cheat%20sheet.md", "python/intro/cheat sheet.md"],
  ]) {
    const entry = route(hash);
    assert.equal(entry.path, path);
    assert.equal(lessonsHashForEntry(entry), hash);
  }
});

test("bad and missing routes fall back to Overview, including unwritten lessons", () => {
  for (const hash of [
    "", "#/glossary", "#/lessons/python/advanced", "#/lessons/absent", "#/lessons/python/intro/extra",
    "#/lessons/python//intro", "#/lessons/%FF", "#/docs/../learner.md", "#/docs/absent.md",
  ]) {
    assert.equal(lessonsHashForEntry(route(hash)), "#/lessons", hash);
  }
  assert.equal(lessonsHashForEntry(readLessonsHash({ ...tree, learner: null }, "#/lessons/learner.md").entry), "#/lessons");
});

test("Markdown link rewriting uses the same route selection as the Lessons rail", () => {
  S.tree = tree;
  try {
    assert.equal(hashForPath(intro.path), "#/lessons/python/intro");
    assert.equal(hashForPath(learner.path), "#/lessons/learner.md");
    assert.equal(hashForPath("python/intro/cheat sheet.md"), "#/docs/python/intro/cheat%20sheet.md");
    assert.equal(lessonsHashForEntry(route(hashForPath("absent.md"))), "#/lessons");
  } finally {
    S.tree = null;
  }
});
