/* Card presentation: one card per node, grouped by folder. Built for modules. */
import { el, icon } from "../dom.js";
import { dependentsOf } from "../model.js";
import { badge, glyph } from "../ui/components.js";

function card(view, node, { selected, onSelect }) {
  const files = node.meta.find((m) => m.label === "Files")?.values?.length || 0;
  const needs = node.deps.length;
  const used = dependentsOf(view, node.id).length;
  return el("button", {
    type: "button", class: `card${selected === node.id ? " is-selected" : ""}`, "data-state": node.state,
    onclick: () => onSelect(node.id),
  }, [
    el("span", { class: "card-top" }, [glyph(node.state, 15), el("code", { class: "card-id" }, [node.id])]),
    el("span", { class: "card-title" }, [node.title]),
    node.summary ? el("span", { class: "card-summary" }, [node.summary]) : null,
    el("span", { class: "card-badges" }, (node.badges || []).map((b) => badge(b.text, b.tone))),
    el("span", { class: "card-foot" }, [
      el("span", { title: "Modules this one reads from" }, [icon("arrowLeft", 12), `${needs} in`]),
      el("span", { title: "Modules that read from this one" }, [icon("arrowRight", 12), `${used} out`]),
      files ? el("span", { title: "Source paths covered" }, [icon("file", 12), `${files}`]) : null,
    ]),
  ]);
}

export function renderCards(view, ctx) {
  const groups = new Map();
  for (const n of view.nodes) {
    const key = n.group || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  return el("div", { class: "cards-view" }, [...groups].map(([group, nodes]) => el("section", { class: "card-group" }, [
    group ? el("header", { class: "list-group-head" }, [el("h3", {}, [group]), el("span", { class: "list-group-count" }, [String(nodes.length)])]) : null,
    el("div", { class: "card-grid" }, nodes.map((n) => card(view, n, ctx))),
  ])));
}
