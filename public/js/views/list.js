/* List presentation: rows grouped by module (when nodes have one) or by state. */
import { el, icon } from "../dom.js";
import { STATE_LABEL } from "../model.js";
import { badge, glyph, stateBar, tag } from "../ui/components.js";
import { fmtDay } from "../util.js";

const STATE_ORDER = ["active", "ready", "waiting", "unknown", "breach", "done", "ok", "skipped", "dropped"];

function row(view, node, { selected, justDone, onSelect }) {
  return el("li", {}, [el("button", {
    type: "button",
    class: `list-row${selected === node.id ? " is-selected" : ""}${justDone.has(`${view.id}#${node.id}`) ? " just-done" : ""}`,
    "data-state": node.state,
    onclick: () => onSelect(node.id),
  }, [
    glyph(node.state, 16),
    el("span", { class: "list-main" }, [
      el("span", { class: "list-title" }, [node.title]),
      node.summary ? el("span", { class: "list-summary" }, [node.summary]) : null,
    ]),
    el("span", { class: "list-side" }, [
      ...(node.badges || []).slice(0, 2).map((b) => badge(b.text, b.tone)),
      node.tag ? tag(node.tag) : null,
      node.day ? el("span", { class: "list-day" }, [icon("calendar", 12), fmtDay(node.day)]) : null,
      el("span", { class: "list-state" }, [STATE_LABEL[node.state] || node.state]),
    ]),
  ])]);
}

function groups(view) {
  const byGroup = view.nodes.some((n) => n.group);
  const map = new Map();
  for (const n of view.nodes) {
    const key = byGroup ? (n.group || "Other") : n.state;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(n);
  }
  const entries = [...map];
  if (!byGroup) entries.sort((a, b) => STATE_ORDER.indexOf(a[0]) - STATE_ORDER.indexOf(b[0]));
  return entries.map(([key, nodes]) => ({ key, byGroup, nodes }));
}

export function renderList(view, ctx) {
  return el("div", { class: "list-view" }, groups(view).map(({ key, byGroup, nodes }) => {
    const counts = {};
    for (const n of nodes) counts[n.state] = (counts[n.state] || 0) + 1;
    return el("section", { class: "list-group" }, [
      el("header", { class: "list-group-head" }, [
        byGroup ? el("h3", {}, [key]) : el("h3", { class: "with-glyph" }, [glyph(key, 14), STATE_LABEL[key] || key]),
        el("span", { class: "list-group-count" }, [String(nodes.length)]),
        byGroup && nodes.length > 1 ? el("span", { class: "list-group-bar" }, [stateBar(counts, nodes.length, { height: 4 })]) : null,
      ]),
      el("ul", { class: "list-rows" }, nodes.map((n) => row(view, n, ctx))),
    ]);
  }));
}
