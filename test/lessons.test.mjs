import assert from "node:assert/strict";
import { mkdir, rename, symlink } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { lessonsConfig } from "../src/lib/config/lessons.mjs";
import { scanTopics } from "../src/lib/scanners/topics.mjs";
import { lesson, makeLessons } from "./helpers.mjs";

test("Lessons tree combines ordered roadmap entries and discoverable Markdown", async (t) => {
  const { lessonsRoot, put, roadmap } = await makeLessons(t);
  await put("learner.md", "# My profile\n");
  await put("python/intro/intro.md", "# Introduction\n");
  await put("python/extra/extra.md", "# Extra lesson\n");
  await put("python/lab/Read me.markdown");
  await put("extra notes/loose.md");
  await put(".private/hidden.md");
  await put("z-topic/z-article/z-article.md");
  await mkdir(path.join(lessonsRoot, "empty"));
  const plan = [
    { ...lesson("intro", "done"), extra: true }, lesson("basics", "skipped"),
    lesson("loops", "planned", ["intro", "intro", "basics"]),
    lesson("chained", "planned", ["loops"]),
    lesson("odd", "new"), lesson("blocked", "planned", ["odd"]),
    lesson("missing", "done"),
  ];
  await roadmap("python", plan, { extra: 1 });
  const tree = await scanTopics(lessonsRoot, lessonsConfig);
  assert.equal(tree.ok, true);
  assert.deepEqual(tree.topics.map(({ slug }) => slug), ["empty", "python", "z-topic"]);
  assert.equal(tree.learner.path, "learner.md");
  assert.equal(tree.learner.title, "My profile");
  assert.deepEqual(tree.files.map(({ path }) => path), [
    "extra notes/loose.md", "learner.md", "python/extra/extra.md", "python/intro/intro.md",
    "python/lab/Read me.markdown", "z-topic/z-article/z-article.md",
  ]);

  const topic = tree.topics[1];
  assert.equal(topic.roadmapPath, "python/roadmap.json");
  assert.equal(topic.title, "python roadmap");
  assert.equal(topic.goal, "Master this topic");
  assert.deepEqual(topic.progress, { done: 2, skipped: 1, total: 7 });
  assert.deepEqual(topic.lessons, plan.map(({ slug, title, objective, requires, status }, i) => ({
    slug, title, objective, requires: [...new Set(requires)], status: status === "new" ? "unknown" : status,
    state: ["done", "skipped", "ready", "waiting", "unknown", "waiting", "done"][i],
    path: slug === "intro" ? "python/intro/intro.md" : null,
  })));
  assert.deepEqual(topic.others.map(({ slug, path, title }) => ({ slug, path, title })), [
    { slug: "extra", path: "python/extra/extra.md", title: "Extra lesson" },
  ]);
  assert.equal(tree.diagnostics.length, 4);
  assert.ok(tree.diagnostics.every((d) => d.severity === "warn" && d.path === "python/roadmap.json"));
  assert.equal(tree.diagnostics.filter((d) => d.message.includes('unknown field "extra"')).length, 2);
  assert.ok(tree.diagnostics.some((d) => d.message.includes("status must be")));
  assert.ok(tree.diagnostics.some((d) => d.message.includes("done, but missing/missing.md")));
  assert.equal(tree.topics[2].roadmapPath, null);
  assert.equal(tree.topics[2].goal, null);
  assert.deepEqual(tree.topics[2].progress, { done: 0, skipped: 0, total: 1 });
});

test("structural roadmap errors leave article lists intact with a diagnostic", async (t) => {
  const { lessonsRoot, put, roadmap } = await makeLessons(t);
  await put("broken/real/real.md");
  await put("broken/roadmap.json", "{");
  await put("invalid/real/real.md");
  await roadmap("invalid", [
    { ...lesson("real", "planned", ["real", "later", "missing", null]), objective: "" },
    lesson("later"), lesson("later"), lesson("../../escape", "done"),
    lesson("bad-req", "planned", "real"),
  ], { title: "", goal: " " });
  await put("shape/roadmap.json", "[]");
  await roadmap("empty", []);
  const tree = await scanTopics(lessonsRoot, lessonsConfig);
  for (const topic of tree.topics) {
    assert.equal(topic.roadmapPath, `${topic.slug}/roadmap.json`);
    assert.equal(topic.goal, null);
    assert.deepEqual(topic.lessons, []);
    const articles = ["broken", "invalid"].includes(topic.slug) ? ["real"] : [];
    assert.deepEqual(topic.others.map(({ slug }) => slug), articles);
    assert.deepEqual(topic.progress, { done: 0, skipped: 0, total: articles.length });
  }
  const messages = tree.diagnostics.map((d) => `${d.severity} ${d.path}: ${d.message}`).join("\n");
  for (const re of [/broken\/roadmap\.json: .*JSON/i, /JSON object/, /non-empty array/,
    /title must be/, /goal must be/, /objective must be/, /duplicate slug/, /slug must be/,
    /requires itself/, /requires "later"/, /requires "missing"/, /requires .*slug/]) {
    assert.match(messages, re);
  }
  assert.ok(tree.diagnostics.every((d) => d.severity === "error"));
});

test("discovery never follows a symlinked topic, article, or roadmap", async (t) => {
  const { lessonsRoot, put, roadmap } = await makeLessons(t);
  await put("topic/discovered/discovered.md");
  await put("topic/case/Case.md");
  await put("other/real/real.md");
  await roadmap("other", [lesson("real", "done")]);
  await symlink(path.join(lessonsRoot, "other"), path.join(lessonsRoot, "alias"));
  await symlink(path.join(lessonsRoot, "other/real/real.md"), path.join(lessonsRoot, "learner.md"));
  await symlink(path.join(lessonsRoot, "other/roadmap.json"), path.join(lessonsRoot, "topic/roadmap.json"));
  await mkdir(path.join(lessonsRoot, "topic/linked"));
  await symlink(path.join(lessonsRoot, "other/real/real.md"), path.join(lessonsRoot, "topic/linked/linked.md"));
  const tree = await scanTopics(lessonsRoot, lessonsConfig);
  assert.equal(tree.learner, null);
  assert.deepEqual(tree.topics.map(({ slug }) => slug), ["other", "topic"]);
  assert.equal(tree.topics[1].roadmapPath, "topic/roadmap.json");
  assert.deepEqual(tree.topics[1].lessons, []);
  assert.deepEqual(tree.topics[1].others.map(({ slug }) => slug), ["discovered"]);
  assert.deepEqual(tree.diagnostics.map(({ path, severity }) => ({ path, severity })), [
    { path: "topic/roadmap.json", severity: "error" },
  ]);
});

test("bounding loose discovery does not hide canonical articles or the profile", async (t) => {
  const { lessonsRoot, put, roadmap } = await makeLessons(t);
  const deep = `a-lab/${"nested/".repeat(20)}deep.md`;
  await put(deep);
  await put("a-lab/loose.md");
  await put("z-topic/intro/intro.md");
  await put("learner.md");
  await roadmap("z-topic", [lesson("intro", "done")]);
  const tree = await scanTopics(lessonsRoot, lessonsConfig);
  assert.deepEqual(tree.files.map(({ path }) => path), ["a-lab/loose.md", "learner.md", "z-topic/intro/intro.md"]);
  assert.equal(tree.topics.find(({ slug }) => slug === "z-topic").lessons[0].path, "z-topic/intro/intro.md");
  assert.equal(tree.diagnostics.length, 1);
  assert.equal(tree.diagnostics[0].severity, "warn");
  assert.match(tree.diagnostics[0].message, /loose.*limited/);
});

test("the topic scanner uses the supplied root and filenames without assigning a mode", async (t) => {
  const { root, lessonsRoot, put } = await makeLessons(t);
  await put("profile.md", "# My profile\n");
  await put("python/plan.json", JSON.stringify({
    title: "My plan", goal: "Learn Python", lessons: [lesson("intro")],
  }));

  const collection = path.join(root, "reading");
  await rename(lessonsRoot, collection);

  const tree = await scanTopics(collection, { learnerPath: "profile.md", roadmapName: "plan.json" });
  assert.equal(tree.name, "reading");
  assert.equal("mode" in tree, false);
  assert.equal(tree.learner.path, "profile.md");
  assert.equal(tree.topics[0].roadmapPath, "python/plan.json");
  assert.equal(tree.topics[0].lessons[0].slug, "intro");
  assert.deepEqual(tree.diagnostics, []);
});
