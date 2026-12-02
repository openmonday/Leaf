/* Plans lens: a JSON file that holds a list of `units` (or `lessons`, `nodes`,
 * `tasks`) with a `slug` and prerequisites is a plan, wherever it lives and
 * whatever it is called.
 *
 * Field names are read tolerantly (`requires`, `dependsOn`, `blockedBy`), and
 * unknown fields are ignored, so the schema can evolve without breaking the
 * viewer; strict validation belongs to the tool that writes the file. A
 * unit's note is any Markdown file named after its slug, preferring the one
 * under the unit's module and the plan's topic folder. A sibling
 * `reviews.json` adds spaced-review state. */
import { titleCase } from "../core/markdown.mjs";
import { findCycles, normalizeStatus, resolveStates, summarize } from "./graph.mjs";
import { assignSlugs, basename, dirname, stem } from "./util.mjs";

const LIST_KEYS = ["units", "lessons", "nodes", "tasks"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = (v) => (Array.isArray(v) ? v : typeof v === "string" && v.trim() ? [v] : []).map(String);

function listKey(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const key = LIST_KEYS.find((k) => Array.isArray(data[k]) && data[k].length);
  if (!key) return null;
  return data[key].every((u) => u && typeof u === "object" && (text(u.slug) || text(u.id))) ? key : null;
}

/** Pick the Markdown note for a unit among files named after its slug. */
function findNote(unit, topic, index) {
  const candidates = index.get(unit.id.toLowerCase()) || [];
  if (candidates.length <= 1) return candidates[0] ?? null;
  const score = (p) => (unit.group && p.includes(`/${unit.group}/`) ? 2 : 0)
    + (topic && (p.startsWith(`${topic}/`) || p.includes(`/${topic}/`)) ? 1 : 0);
  const ranked = candidates.map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
  return ranked[0][0] > 0 ? ranked[0][1] : null;
}

const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function readReviews(raw, nodes) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  const saved = new Map((Array.isArray(data?.items) ? data.items : []).filter((i) => i?.unit).map((i) => [i.unit, i]));
  const items = [];
  for (const node of nodes) {
    if (node.state !== "done" || node.tag === "test") continue;
    const item = saved.get(node.id);
    saved.delete(node.id);
    const due = item?.due ?? (node.day && DATE.test(node.day) ? addDays(node.day, 1) : null);
    if (due) items.push({ node: node.id, box: Number(item?.box) || 1, due });
  }
  for (const item of saved.values()) {
    if (DATE.test(item.due || "") && nodes.some((n) => n.id === item.unit)) {
      items.push({ node: item.unit, box: Number(item.box) || 1, due: item.due });
    }
  }
  return items;
}

export const plansLens = {
  id: "plans",
  label: "Plans",
  async scan(ctx) {
    const diagnostics = [];
    const plans = [];
    const noteIndex = new Map();
    for (const f of ctx.md) {
      const key = stem(f.path).toLowerCase();
      if (!noteIndex.has(key)) noteIndex.set(key, []);
      noteIndex.get(key).push(f.path);
    }

    for (const file of ctx.json) {
      const raw = await ctx.readText(file.path);
      if (raw == null || !/"(units|lessons|nodes|tasks)"/.test(raw)) continue;
      let data;
      try { data = JSON.parse(raw); } catch { continue; }
      const key = listKey(data);
      if (!key) continue;
      plans.push({ file, data, key, dir: dirname(file.path) });
    }
    assignSlugs(plans, (p) => basename(p.dir) || stem(p.file.path), (p) => p.file.path);

    const views = [];
    const docs = [];
    for (const plan of plans) {
      const { file, data, key, dir } = plan;
      const topic = basename(dir);
      const seen = new Set();
      const nodes = [];
      data[key].forEach((u, i) => {
        const id = text(u.slug) || text(u.id);
        const at = `${key}[${i}] (${id})`;
        if (seen.has(id)) {
          diagnostics.push({ severity: "error", path: file.path, message: `${at}: duplicate slug` });
          return;
        }
        seen.add(id);
        const raw = u.status;
        const status = normalizeStatus(raw ?? "planned");
        if (status === "unknown") diagnostics.push({ severity: "warn", path: file.path, message: `${at}: unknown status "${raw}"` });
        const group = text(u.module) || text(u.group) || null;
        const sources = list(u.sources);
        const day = text(u.day) || text(u.date);
        nodes.push({
          id,
          title: text(u.title) || titleCase(id),
          status,
          statusRaw: raw ?? null,
          deps: [...new Set(list(u.requires ?? u.dependsOn ?? u.blockedBy ?? u.after))],
          summary: text(u.objective) || text(u.summary) || text(u.description) || "",
          group,
          day: day && DATE.test(day) ? day : null,
          tag: text(u.kind) || text(u.type),
          meta: [
            ...(group ? [{ label: "Module", value: group }] : []),
            ...(day ? [{ label: "Day", value: day }] : []),
            ...(sources.length ? [{ label: "Sources", values: sources }] : []),
          ],
          badges: [],
          docs: [],
        });
      });

      const ids = new Set(nodes.map((n) => n.id));
      resolveStates(nodes, (n) => n.status === "done" || n.status === "skipped");
      const viewId = `plans/${plan.slug}`;
      for (const node of nodes) {
        for (const dep of node.deps) {
          if (!ids.has(dep)) diagnostics.push({ severity: "error", path: file.path, message: `${node.id}: requires "${dep}", which is not in this plan` });
          else if (dep === node.id) diagnostics.push({ severity: "error", path: file.path, message: `${node.id}: requires itself` });
        }
        const notePath = findNote(node, topic, noteIndex);
        if (notePath) {
          node.docs.push({ role: "note", label: "Note", path: notePath });
          docs.push({ path: notePath, role: "note", label: "Note", view: viewId, node: node.id });
        } else if (node.status === "done") {
          diagnostics.push({ severity: "warn", path: file.path, message: `${node.id}: done, but no note named ${node.id}.md was found` });
        }
      }
      for (const cycle of findCycles(nodes)) {
        diagnostics.push({ severity: "error", path: file.path, message: `dependency cycle: ${cycle.join(" → ")}` });
      }

      const reviewsFile = ctx.json.find((f) => f.path === `${dir ? `${dir}/` : ""}reviews.json`);
      const reviews = reviewsFile ? readReviews(await ctx.readText(reviewsFile.path) || "", nodes) : null;
      const learner = ctx.byDir.get(dir)?.find((f) => basename(f.path).toLowerCase() === "learner.md");

      views.push({
        lens: "plans", lensLabel: "Plans", slug: plan.slug,
        title: text(data.title) || titleCase(topic || "plan"),
        path: file.path,
        noun: ["unit", "units"],
        presentations: nodes.some((n) => n.day) ? ["graph", "list", "schedule"] : ["graph", "list"],
        nodes,
        summary: summarize(nodes),
        plan: {
          outcome: text(data.outcome) || text(data.goal),
          doneTest: text(data.doneTest),
          start: DATE.test(data.start || "") ? data.start : null,
          deadline: DATE.test(data.deadline || "") ? data.deadline : null,
          status: text(data.status),
          learner: learner?.path ?? null,
        },
        reviews,
      });
    }
    return { views, docs, diagnostics };
  },
};
