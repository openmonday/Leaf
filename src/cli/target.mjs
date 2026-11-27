/* Resolve `leaf <path>` into a server mode, a root, and an initial hash route.
 *
 * Targets under `.lessons/` open the Lessons view. The workspace view is for
 * `.context/` and its documents, except for reference checkouts, which open as
 * Markdown libraries. Other Markdown files open as libraries from their folder.
 */
import fsp from "node:fs/promises";
import path from "node:path";
import { CONTEXT_DIR, REFERENCE_DIR, isContextDir, isReferencePath } from "../lib/context/workspace.mjs";
import { isDocName } from "../lib/documents/markdown.mjs";
import { readMarkdown } from "../lib/documents/read.mjs";
import { articlePath, articleSlug, isSlug, LEARNER_PATH, LESSONS_DIR } from "../lib/lessons/layout.mjs";
import { parseTask } from "../lib/context/task.mjs";

const fail = (message) => Object.assign(new Error(message), { leaf: true });
const toPosix = (p) => p.split(path.sep).join("/");

/** Same encoding as public/js/routing/doc-path.js, so the hash route matches. */
export function encodeDocPath(rel) {
  return String(rel || "").split("/").map(encodeURIComponent).join("/");
}

/** The hash route the page should open for a file inside a `.context` workspace. */
export async function contextRoute(dataDir, file) {
  const rel = toPosix(path.relative(dataDir, file));
  if (rel === "GLOSSARY.md") return "#/glossary";
  if (isReferencePath(rel)) return null;

  const record = rel.match(/^map\/(.+)\.md$/);
  if (record) return `#/map/${encodeDocPath(record[1])}`;

  const spec = rel.match(/^issues\/([^/]+)\/spec\.md$/);
  if (spec) return `#/issues/${encodeDocPath(spec[1])}`;

  const research = rel.match(/^issues\/([^/]+)\/research\.md$/);
  if (research) return `#/issues/${encodeDocPath(research[1])}/research`;

  const taskFile = rel.match(/^issues\/([^/]+)\/tasks\/[^/]+\.md$/);
  if (taskFile) {
    const md = await fsp.readFile(file, "utf8").catch(() => null);
    const n = md == null ? null : parseTask(md).n;
    if (n != null) return `#/issues/${encodeDocPath(taskFile[1])}/${n}`;
  }

  // Every other Markdown file opens from the Overview tree.
  return `#/overview/${encodeDocPath(rel)}`;
}

/** The hash route the page should open for a folder inside a `.context` workspace. */
export function contextDirRoute(dataDir, dir) {
  const rel = toPosix(path.relative(dataDir, dir));
  if (rel === "map") return "#/map";
  if (rel === "issues") return "#/issues";
  const issue = rel.match(/^issues\/([^/]+)(?:\/(?:tasks|research))?$/);
  if (issue) return `#/issues/${encodeDocPath(issue[1])}`;
  return null;
}

async function findDataDir(target, isDir) {
  if (isDir) {
    if (path.basename(target) === CONTEXT_DIR && await isContextDir(target)) return target;
    const child = path.join(target, CONTEXT_DIR);
    if (await isContextDir(child)) return child;
  }
  let dir = target;
  for (;;) {
    if (path.basename(dir) === CONTEXT_DIR && await isContextDir(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function inReferenceCheckout(abs) {
  const parts = abs.split(path.sep);
  return parts.some((part, i) => part === CONTEXT_DIR && parts[i + 1] === REFERENCE_DIR);
}

function findLessonsDir(target, isDir) {
  let dir = isDir ? target : path.dirname(target);
  for (;;) {
    if (path.basename(dir) === LESSONS_DIR) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

async function lessonsRoute(root, real, isDir) {
  const rel = toPosix(path.relative(root, real));
  if (rel === ".." || rel.startsWith("../") || path.isAbsolute(rel)) {
    throw fail("target is outside the .lessons directory");
  }
  const [topic, slug] = rel.split("/");
  if (!isDir && isDocName(rel)) {
    if (rel === LEARNER_PATH) return `#/lessons/${LEARNER_PATH}`;
    if (articleSlug(rel)) return `#/lessons/${topic}/${slug}`;
    return `#/docs/${encodeDocPath(rel)}`;
  }
  if (!isSlug(topic) || (!isDir && !slug)) return "#/lessons";
  if (isSlug(slug)) {
    const candidate = articlePath(topic, slug);
    const doc = await readMarkdown(root, candidate).catch(() => null);
    if (doc?.path === candidate) return `#/lessons/${topic}/${slug}`;
  }
  return `#/lessons/${topic}`;
}

/**
 * Decide what a path means for the viewer.
 * Returns { mode, root, dataDir, route, file }.
 */
export async function resolveTarget(input = ".", cwd = process.cwd()) {
  const abs = path.resolve(cwd, input);
  let stat;
  try {
    stat = await fsp.stat(abs);
  } catch {
    throw fail(`no such file or folder: ${input}`);
  }

  const isDir = stat.isDirectory();
  if (!isDir && !stat.isFile()) throw fail(`not a file or folder: ${input}`);

  const lessonsDir = findLessonsDir(abs, isDir);
  let reference = inReferenceCheckout(abs);
  if (lessonsDir && !reference) {
    const [root, real] = await Promise.all([fsp.realpath(lessonsDir), fsp.realpath(abs)]);
    reference = inReferenceCheckout(root);
    if (!reference) {
      const route = await lessonsRoute(root, real, isDir);
      if (!inReferenceCheckout(real)) {
        return { mode: "lessons", root: lessonsDir, dataDir: lessonsDir, route, file: !isDir };
      }
      reference = true;
    }
  }

  if (isDir) {
    const dataDir = reference ? null : await findDataDir(abs, true);
    if (dataDir && !isReferencePath(path.relative(dataDir, abs))) {
      return {
        mode: "context", root: path.dirname(dataDir), dataDir,
        route: contextDirRoute(dataDir, abs), file: false,
      };
    }
    return { mode: "docs", root: abs, dataDir: null, route: null, file: false };
  }

  const dataDir = reference ? null : await findDataDir(path.dirname(abs), false);
  if (dataDir && !isReferencePath(toPosix(path.relative(dataDir, abs)))) {
    const route = await contextRoute(dataDir, abs);
    if (route) {
      return { mode: "context", root: path.dirname(dataDir), dataDir, route, file: true };
    }
  }

  if (!isDocName(abs)) throw fail(`not a Markdown file: ${input}`);
  const root = path.dirname(abs);
  return {
    mode: "docs",
    root,
    dataDir: null,
    route: `#/docs/${encodeDocPath(path.relative(root, abs))}`,
    file: true,
  };
}
