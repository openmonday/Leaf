/* The Lessons model: discover Markdown independently of its topic's roadmap,
 * so even a broken plan leaves every readable article available. */
import fs from "node:fs/promises";
import path from "node:path";
import { readDocsAsset, readDocsDoc } from "../docs/read.mjs";
import { isDocName } from "../docs/scan.mjs";
import { firstH1, titleCase } from "../markdown.mjs";
import { LEARNER_PATH, ROADMAP_NAME, articlePath, isSlug } from "./layout.mjs";
import { parseRoadmap } from "./roadmap.mjs";

const MAX_LOOSE_FILES = 2000;
const MAX_LOOSE_DIRS = 2000;
const MAX_LOOSE_DEPTH = 12;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

async function entries(root, rel) {
  const all = await fs.readdir(path.join(root, rel), { withFileTypes: true });
  return all.filter(({ name }) => !name.startsWith("."))
    .sort((a, b) => compare(a.name, b.name));
}

async function readSummary(root, rel, fallbackTitle = path.posix.basename(rel)) {
  const doc = await readDocsDoc(root, rel).catch(() => null);
  if (doc?.path !== rel) return null;
  return { path: rel, title: firstH1(doc.md) || fallbackTitle, mtime: doc.mtime };
}

// Canonical articles and the profile are already in files. A lab or other
// supporting folder can have a large generated tree; it cannot exhaust their
// discovery budget or delay roadmap validation.
async function discoverLoose(root, rel, children, depth, files, state) {
  for (const entry of children) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (depth >= MAX_LOOSE_DEPTH || state.dirs >= MAX_LOOSE_DIRS) {
        state.truncated = true;
        continue;
      }
      state.dirs += 1;
      const nested = await entries(root, child).catch(() => []);
      await discoverLoose(root, child, nested, depth + 1, files, state);
    } else if (entry.isFile() && isDocName(entry.name) && !files.has(child)) {
      if (state.docs >= MAX_LOOSE_FILES) {
        state.truncated = true;
        continue;
      }
      const summary = await readSummary(root, child);
      if (!summary) continue;
      files.set(child, summary);
      state.docs += 1;
    }
  }
}

async function readRoadmap(root, topic, entry, articles, diagnostics) {
  const rel = `${topic}/${ROADMAP_NAME}`;
  const asset = entry.isFile() ? await readDocsAsset(root, rel).catch(() => null) : null;
  if (!asset) {
    diagnostics.push({ severity: "error", path: rel, message: "cannot read roadmap JSON as a regular file within the Lessons root" });
    return null;
  }
  return parseRoadmap(asset.body.toString("utf8"), articles, rel, diagnostics);
}

export async function scanLessons(inputRoot) {
  const root = await fs.realpath(inputRoot);
  const diagnostics = [];
  const files = new Map();
  const topics = [];
  const top = await entries(root, "");
  const learner = top.some((entry) => entry.isFile() && entry.name === LEARNER_PATH)
    ? await readSummary(root, LEARNER_PATH) : null;
  if (learner) files.set(learner.path, learner);

  for (const entry of top) {
    if (!entry.isDirectory() || !isSlug(entry.name)) continue;
    const slug = entry.name;
    const children = await entries(root, slug).catch(() => []);
    const articles = new Map();
    for (const child of children) {
      if (!child.isDirectory() || !isSlug(child.name)) continue;
      const rel = articlePath(slug, child.name);
      // Use the directory entry to require the exact filename (even on a
      // case-insensitive filesystem) and to avoid following an article link.
      const lessonFiles = await fs.readdir(path.join(root, slug, child.name), { withFileTypes: true }).catch(() => []);
      if (!lessonFiles.some((file) => file.isFile() && file.name === `${child.name}.md`)) continue;
      const summary = await readSummary(root, rel, titleCase(child.name));
      if (!summary) continue;
      files.set(rel, summary);
      articles.set(child.name, { ...summary, slug: child.name });
    }
    const roadmapEntry = children.find(({ name }) => name === ROADMAP_NAME);
    const roadmap = roadmapEntry ? await readRoadmap(root, slug, roadmapEntry, articles, diagnostics) : null;
    const lessons = roadmap?.lessons ?? [];
    const planned = new Set(lessons.map(({ slug }) => slug));
    const others = [...articles.values()].filter(({ slug }) => !planned.has(slug));
    topics.push({
      slug,
      title: roadmap?.title ?? titleCase(slug),
      goal: roadmap?.goal ?? null,
      roadmapPath: roadmapEntry ? `${slug}/${ROADMAP_NAME}` : null,
      progress: {
        done: lessons.filter(({ status }) => status === "done").length,
        skipped: lessons.filter(({ status }) => status === "skipped").length,
        total: roadmap ? lessons.length : others.length,
      },
      lessons,
      others,
    });
  }

  const state = { docs: 0, dirs: 0, truncated: false };
  await discoverLoose(root, "", top, 0, files, state);
  if (state.truncated) {
    diagnostics.push({ severity: "warn", path: ".", message: `loose Markdown discovery was limited to ${MAX_LOOSE_FILES} files, ${MAX_LOOSE_DIRS} folders, and ${MAX_LOOSE_DEPTH} levels` });
  }
  diagnostics.sort((a, b) => Number(a.severity !== "error") - Number(b.severity !== "error"));
  return {
    ok: true,
    mode: "lessons",
    root,
    name: path.basename(root),
    learner,
    topics,
    files: [...files.values()].sort((a, b) => compare(a.path, b.path)),
    diagnostics,
  };
}
