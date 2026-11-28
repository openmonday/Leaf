/* Startup and --check summaries, plus the startup file list. */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const natural = (a, b) => collator.compare(a, b);

export function report(tree) {
  const issues = tree.issues.length;
  const tasks = tree.issues.reduce((n, issue) => n + issue.tasks.length, 0);
  const done = tree.issues.reduce((n, issue) => n + issue.progress.done, 0);
  const errors = tree.diagnostics.filter((d) => d.severity === "error").length;
  return { issues, tasks, done, records: tree.map.records.length, errors, diagnostics: tree.diagnostics.length };
}

/** The one-line startup and --check summary for docs mode. */
export function reportDocs(tree) {
  const sections = tree.sections.length;
  const docs = tree.sections.reduce((n, s) => n + s.count, 0);
  const errors = tree.diagnostics.filter((d) => d.severity === "error").length;
  return { sections, docs, errors, diagnostics: tree.diagnostics.length };
}

export function reportLessons(tree) {
  const progress = tree.topics.reduce((sum, { progress }) => ({
    lessons: sum.lessons + progress.total,
    done: sum.done + progress.done,
    skipped: sum.skipped + progress.skipped,
  }), { lessons: 0, done: 0, skipped: 0 });
  const errors = tree.diagnostics.filter((d) => d.severity === "error").length;
  return { topics: tree.topics.length, docs: tree.files.length, ...progress, errors, diagnostics: tree.diagnostics.length };
}

function walkDocs(nodes, out) {
  for (const node of nodes || []) {
    if (node.type === "file") out.push(node.path);
    else walkDocs(node.children, out);
  }
}

function docsPaths(tree) {
  const paths = [];
  for (const section of tree.sections || []) walkDocs(section.tree, paths);
  return paths;
}

function contextPaths(tree) {
  const paths = [];
  walkDocs(tree.files?.children, paths);
  return paths;
}

function decodeSegment(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function openedDocument(hash) {
  const match = String(hash || "").split("?")[0].match(/^#\/docs\/(.+)$/);
  return match ? match[1].split("/").map(decodeSegment).join("/") : null;
}

/** Every Markdown file the scanner found, with the currently opened one marked. */
export function detectedFiles(tree, hash = "") {
  const paths = tree.mode === "lessons" ? tree.files.map(({ path }) => path)
    : tree.mode === "docs" ? docsPaths(tree) : contextPaths(tree);
  const opened = tree.mode === "docs" ? openedDocument(hash) : null;
  return [...new Set(paths)]
    .sort(natural)
    .map((path) => ({ path, opened: path === opened }));
}

function style(stream = process.stdout) {
  const enabled = process.env.FORCE_COLOR
    ? process.env.FORCE_COLOR !== "0"
    : !process.env.NO_COLOR && Boolean(stream.isTTY) && process.env.TERM !== "dumb";
  const wrap = (code, close) => (text) => (enabled ? `\u001b[${code}m${text}\u001b[${close}m` : String(text));
  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    green: wrap(32, 39),
  };
}

/** The startup file list. Kept plain when stdout is not a terminal. */
export function formatFileList(tree, hash = "", stream = process.stdout) {
  const files = detectedFiles(tree, hash);
  const s = style(stream);
  const lines = [`${s.bold("Files")} ${s.dim(`(${files.length} detected)`)}`];

  if (!files.length) {
    lines.push(`  ${s.dim("(none)")}`);
    return lines.join("\n");
  }

  for (const file of files) {
    lines.push(file.opened
      ? `  ${s.green("●")} ${s.bold(file.path)}  ${s.green("opened")}`
      : `  ${s.dim("○")} ${file.path}`);
  }
  return lines.join("\n");
}
