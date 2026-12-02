/* Startup and --check summaries, plus the startup file list. */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const natural = (a, b) => collator.compare(a, b);

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function report(model) {
  const errors = model.diagnostics.filter((d) => d.severity === "error").length;
  return { errors, diagnostics: model.diagnostics.length };
}

/** One line per view, plus the document count. */
export function summaryLines(model) {
  const lines = [count(model.docCount, "document")];
  for (const view of model.views) {
    const [one, many] = view.noun || ["item", "items"];
    const { total, done, counts } = view.summary;
    const parts = [count(total, one, many)];
    if (view.nodes.some((n) => ["done", "ready", "waiting"].includes(n.state))) {
      parts.push(`${done} done`);
      if (counts.ready) parts.push(`${counts.ready} ready`);
    }
    lines.push(`${view.lensLabel.padEnd(8)} ${view.title} (${view.path || "."}): ${parts.join(" · ")}`);
  }
  return lines;
}

function walkDocs(nodes, out) {
  for (const node of nodes || []) {
    if (node.type === "file") out.push(node.path);
    else walkDocs(node.children, out);
  }
}

function decodeSegment(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function openedDocument(hash) {
  const match = String(hash || "").split("?")[0].match(/^#\/doc\/(.+)$/);
  return match ? match[1].split("/").map(decodeSegment).join("/") : null;
}

/** Every Markdown file the scanner found, with the currently opened one marked. */
export function detectedFiles(model, hash = "") {
  const paths = [];
  walkDocs(model.tree, paths);
  const opened = openedDocument(hash);
  return [...new Set(paths)].sort(natural).map((path) => ({ path, opened: path === opened }));
}

function style(stream = process.stdout) {
  const enabled = process.env.FORCE_COLOR
    ? process.env.FORCE_COLOR !== "0"
    : !process.env.NO_COLOR && Boolean(stream.isTTY) && process.env.TERM !== "dumb";
  const wrap = (code, close) => (text) => (enabled ? `\u001b[${code}m${text}\u001b[${close}m` : String(text));
  return { bold: wrap(1, 22), dim: wrap(2, 22), green: wrap(32, 39) };
}

/** The startup file list. Kept plain when stdout is not a terminal. */
export function formatFileList(model, hash = "", stream = process.stdout) {
  const files = detectedFiles(model, hash);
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
