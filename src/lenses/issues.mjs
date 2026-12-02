/* Issues lens: any folder whose `spec.md` opens with `Status:` and/or
 * `Blocked by:` lines is an issue, and its parent folder is a collection.
 *
 * Detection is by content, never by folder name, so `.ir/issues/`,
 * `.context/issues/`, or `work/tickets/` all work. Every other Markdown file
 * beside a spec (interface.md, research.md, whatever a skill adds next) is a
 * companion document, discovered rather than listed. */
import { bullets, firstH1, firstParagraph, headerFields, sectionLines, titleCase } from "../core/markdown.mjs";
import { findCycles, normalizeStatus, resolveStates, summarize } from "./graph.mjs";
import { assignSlugs, basename, dirname, groupBy, stem } from "./util.mjs";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISSUE_STATUSES = new Set(["pending", "active", "done", "dropped"]);
const NONE = /^(none|n\/a|-|—|)$/i;
const HEADER_META = ["branch", "base"];

function checklist(md) {
  const lines = sectionLines(md, "Verification") || [];
  const boxes = lines.filter((l) => /^\s*[-*]\s+\[[ xX]\]/.test(l));
  return { done: boxes.filter((l) => /\[[xX]\]/.test(l)).length, total: boxes.length };
}

function parseIssue(file, md, siblings, diagnostics) {
  const dir = dirname(file.path);
  const slug = basename(dir);
  const push = (severity, message) => diagnostics.push({ severity, path: file.path, message });
  const { fields, dupes } = headerFields(md);

  const statusRaw = fields.get("status") ?? null;
  const status = normalizeStatus(statusRaw);
  if (!ISSUE_STATUSES.has(status) || dupes.has("status")) {
    push("error", "spec needs one Status line: pending, in-progress, done, or dropped");
  }

  const blockedRaw = fields.get("blocked by");
  const deps = blockedRaw == null || NONE.test(blockedRaw) ? []
    : [...new Set(blockedRaw.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean))];
  const blockersValid = blockedRaw != null && !dupes.has("blocked by") && deps.every((s) => SLUG.test(s));
  if (!blockersValid) push("error", "spec needs one Blocked by line: None or a comma-separated list of issue slugs");

  const questions = sectionLines(md, "Open questions");
  const open = bullets(questions).filter((q) => !NONE.test(q));
  const openCount = open.length || (questions && questions.some((l) => l.trim() && !NONE.test(l.trim())) ? 1 : 0);
  const checks = checklist(md);
  const goal = sectionLines(md, "Goal") || sectionLines(md, "Problem Statement");
  const body = md.split(/^##\s/m)[1] ?? "";

  const docs = [
    { role: "spec", label: "Spec", path: file.path },
    ...siblings.map((s) => ({ role: stem(s.path).toLowerCase(), label: titleCase(stem(s.path)), path: s.path })),
  ];

  const badges = [];
  if (openCount) badges.push({ text: `${openCount} open question${openCount === 1 ? "" : "s"}`, tone: "warn" });
  if (checks.total) badges.push({ text: `${checks.done}/${checks.total} checks`, tone: checks.done === checks.total ? "good" : "neutral" });

  const meta = HEADER_META.filter((k) => fields.get(k)).map((k) => ({
    label: titleCase(k), value: fields.get(k), code: true,
  }));

  return {
    id: slug,
    title: firstH1(md) || titleCase(slug),
    status: ISSUE_STATUSES.has(status) ? status : "unknown",
    statusRaw,
    deps: blockersValid ? deps : [],
    summary: firstParagraph(goal) || firstParagraph(body.split(/\r?\n/).slice(1)),
    meta,
    badges,
    docs,
    path: dir,
  };
}

export const issuesLens = {
  id: "issues",
  label: "Issues",
  async scan(ctx) {
    const diagnostics = [];
    const issues = [];
    for (const file of ctx.md.filter((f) => basename(f.path).toLowerCase() === "spec.md")) {
      const md = await ctx.readText(file.path);
      if (md == null) continue;
      const { fields } = headerFields(md);
      if (!fields.has("status") && !fields.has("blocked by")) continue;
      const siblings = (ctx.byDir.get(dirname(file.path)) || [])
        .filter((f) => f.path !== file.path)
        .sort((a, b) => a.path.localeCompare(b.path));
      issues.push(parseIssue(file, md, siblings, diagnostics));
    }

    const collections = [...groupBy(issues, (i) => dirname(i.path))].map(([path, nodes]) => ({ path, nodes }));
    assignSlugs(collections, (c) => basename(c.path) || "issues", (c) => c.path || "issues");

    const views = [];
    const docs = [];
    for (const { path, nodes, slug } of collections) {
      nodes.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
      resolveStates(nodes);
      const ids = new Set(nodes.map((n) => n.id));
      for (const node of nodes) {
        for (const dep of node.deps) {
          if (!ids.has(dep)) {
            diagnostics.push({ severity: "error", path: node.docs[0].path, message: `blocked by "${dep}", which is not an issue in ${path || "this folder"}` });
          }
        }
        for (const doc of node.docs) docs.push({ ...doc, view: `issues/${slug}`, node: node.id });
      }
      for (const cycle of findCycles(nodes)) {
        diagnostics.push({ severity: "error", path: nodes.find((n) => n.id === cycle[0]).docs[0].path, message: `dependency cycle: ${cycle.join(" → ")}` });
      }
      views.push({
        lens: "issues", lensLabel: "Issues", slug,
        title: titleCase(basename(path) || "issues"),
        path,
        noun: ["issue", "issues"],
        presentations: ["graph", "list"],
        nodes: nodes.map(({ path: _p, ...n }) => n),
        summary: summarize(nodes),
      });
    }
    return { views, docs, diagnostics };
  },
};
