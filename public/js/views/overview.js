/* The landing dashboard: what to do next, what is due, and what changed. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { lensGroups, nodeOf, readyNodes, views } from "../model.js";
import { empty, glyph, section, stat, tag } from "../ui/components.js";
import { daysBetween, fmtDay, plural, relDay, relTime, today } from "../util.js";
import { viewCard } from "./collection.js";
import { diagnosticsPanel } from "./diagnostics.js";

const baseNoExt = (p) => p.split("/").pop().replace(/\.(md|markdown)$/i, "");

function nodeRow(view, node, { sub, mode = null } = {}) {
  return el("li", {}, [el("a", { class: "task", href: href.view(view, node.id, mode) }, [
    glyph(node.state, 16),
    el("span", { class: "task-main" }, [
      el("span", { class: "task-title" }, [node.title]),
      el("span", { class: "task-sub" }, [sub || view.title]),
    ]),
    node.tag ? tag(node.tag) : null,
    icon("chevron", 14),
  ])]);
}

function plannedToday() {
  const now = today();
  const out = [];
  for (const view of views()) {
    for (const node of view.nodes) {
      if (!node.day || ["done", "skipped", "dropped"].includes(node.state)) continue;
      const d = daysBetween(now, node.day);
      if (d <= 0) out.push({ view, node, late: -d });
    }
  }
  return out.sort((a, b) => b.late - a.late);
}

function dueReviews() {
  const now = today();
  const out = [];
  for (const view of views()) {
    for (const item of view.reviews || []) {
      if (item.due <= now) {
        const node = nodeOf(view, item.node);
        if (node) out.push({ view, node, item });
      }
    }
  }
  return out.sort((a, b) => (a.item.due < b.item.due ? -1 : 1));
}

function hero(model) {
  const last = model.recent?.[0];
  return el("header", { class: "hero" }, [
    el("div", {}, [
      el("span", { class: "eyebrow" }, ["Workspace"]),
      el("h1", {}, [model.name]),
      el("p", { class: "hero-path" }, [el("code", {}, [model.root])]),
    ]),
    last ? el("a", { class: "hero-last", href: href.doc(last.path) }, [
      el("span", { class: "eyebrow" }, [icon("clock", 11), ` Last change · ${relTime(last.mtime)}`]),
      el("strong", {}, [baseNoExt(last.path)]),
    ]) : null,
  ]);
}

function statRow(model, today_, reviews, late) {
  const stats = [];
  for (const g of lensGroups()) {
    const total = g.views.reduce((n, v) => n + v.summary.total, 0);
    const done = g.views.reduce((n, v) => n + v.summary.done, 0);
    const [one, many] = g.views[0].noun;
    const progress = g.views.some((v) => v.nodes.some((n) => ["done", "ready", "waiting", "active"].includes(n.state)));
    stats.push(stat({
      label: g.label, ic: g.lens === "plans" ? "calendar" : g.lens === "issues" ? "flag" : "box",
      value: progress ? `${done}/${total}` : total,
      hint: progress ? `${many} done` : plural(total, one, many),
      href: g.views.length === 1 ? href.view(g.views[0]) : href.lens(g.lens),
    }));
  }
  stats.unshift(stat({ label: "Documents", ic: "file", value: model.docCount, hint: `in ${model.tree.filter((n) => n.type === "dir").length} folders` }));
  if (today_ || late) stats.push(stat({ label: "Today", ic: "target", value: today_, hint: late ? `${late} overdue` : "units planned", tone: late ? "warn" : null }));
  if (reviews) stats.push(stat({ label: "Reviews due", ic: "repeat", value: reviews, hint: "spaced retrieval", tone: "accent" }));
  const problems = model.diagnostics.length;
  if (problems) stats.push(stat({ label: "Problems", ic: "alert", value: problems, hint: `${model.diagnostics.filter((d) => d.severity === "error").length} errors`, tone: "bad" }));
  return el("div", { class: "stat-grid" }, stats);
}

function folders(model) {
  const dirs = model.tree.filter((n) => n.type === "dir");
  if (!dirs.length) return null;
  return section("Folders", el("div", { class: "folder-grid" }, dirs.slice(0, 18).map((d) => {
    const first = (function find(nodes) { for (const n of nodes) { if (n.type === "file") return n; const f = find(n.children); if (f) return f; } return null; })(d.children);
    return el("a", { class: "folder-card", href: first ? href.doc(first.path) : "#/", title: d.path }, [
      icon("folder", 18), el("span", { class: "folder-name" }, [d.name]), el("span", { class: "folder-count" }, [String(d.count)]),
    ]);
  })));
}

export function renderOverview(host) {
  const model = S.model;
  document.title = model.name;
  if (!model.docCount && !model.views.length) {
    host.replaceChildren(el("div", { class: "page" }, [hero(model), empty("No Markdown found here", "Put .md files in this folder or point folio at another one — plans, issues, and module maps appear on their own.", "folder")]));
    return;
  }

  const ready = readyNodes();
  const active = views().flatMap((view) => view.nodes.filter((n) => n.state === "active").map((node) => ({ view, node })));
  const todayItems = plannedToday();
  const reviews = dueReviews();
  const late = todayItems.filter((t) => t.late > 0).length;
  const upNext = [...active, ...ready.filter((r) => !todayItems.some((t) => t.node === r.node))].slice(0, 7);

  const cols = [];
  if (todayItems.length) {
    cols.push(section("Today", el("ul", { class: "task-list" }, todayItems.slice(0, 7).map(({ view, node, late: l }) =>
      nodeRow(view, node, { sub: `${view.title}${node.group ? ` · ${node.group}` : ""}${l ? ` · ${plural(l, "day")} overdue` : ""}`, mode: "schedule" }))), {
      aside: el("span", { class: "section-aside" }, [fmtDay(today())]),
    }));
  }
  if (upNext.length) {
    cols.push(section("Up next", el("ul", { class: "task-list" }, upNext.map(({ view, node }) => nodeRow(view, node, { sub: `${view.title}${node.state === "active" ? " · in progress" : ""}` })))));
  }
  if (reviews.length) {
    cols.push(section("Review due", el("ul", { class: "task-list" }, reviews.slice(0, 6).map(({ view, node, item }) =>
      nodeRow(view, node, { sub: `${view.title} · box ${item.box} · ${relDay(item.due)}`, mode: "list" })))));
  }

  const recent = (model.recent || []).slice(0, 7);
  host.replaceChildren(el("div", { class: "page overview" }, [
    hero(model),
    statRow(model, todayItems.length, reviews.length, late),
    cols.length ? el("div", { class: `columns cols-${Math.min(cols.length, 3)}` }, cols) : null,
    model.views.length ? section("Views", el("div", { class: "view-grid" }, model.views.map(viewCard))) : null,
    el("div", { class: "columns cols-2" }, [
      recent.length ? section("Recently changed", el("ul", { class: "recent-list" }, recent.map((r) => el("li", {}, [el("a", { href: href.doc(r.path), title: r.path }, [
        icon("file", 14), el("span", { class: "recent-name" }, [baseNoExt(r.path)]),
        el("span", { class: "recent-dir" }, [r.path.includes("/") ? r.path.slice(0, r.path.lastIndexOf("/")) : ""]),
        el("span", { class: "recent-time" }, [relTime(r.mtime)]),
      ])])))) : null,
      model.pins?.length ? section("Pinned", el("ul", { class: "recent-list" }, model.pins.map((p) => el("li", {}, [el("a", { href: href.doc(p.path), title: p.path }, [
        icon("book", 14), el("span", { class: "recent-name" }, [p.label]), el("span", { class: "recent-dir" }, [p.path]),
      ])])))) : null,
    ]),
    folders(model),
    model.diagnostics.length ? el("div", { id: "problems", class: "section" }, [diagnosticsPanel(model.diagnostics, { open: true })]) : null,
  ]));
}
