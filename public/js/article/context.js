/* The card above a document that belongs to a view: which item it is, how far
 * along, what it depends on, and its sibling documents. */
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { dependentsOf, nodeOf } from "../model.js";
import { glyph, stateBadge, tag } from "../ui/components.js";

function links(view, ids) {
  return ids.slice(0, 6).map((id) => {
    const n = nodeOf(view, id);
    return el("a", { class: "rel", href: n ? href.doc(n.docs[0]?.path ?? "") : "#/", title: n?.title || id }, [
      glyph(n?.state || "unknown", 12), el("span", {}, [n?.title || id]),
    ]);
  });
}

export function contextCard({ view, node }, path) {
  const needs = node.deps;
  const unblocks = dependentsOf(view, node.id).map((n) => n.id);
  const siblings = node.docs.length > 1 ? el("div", { class: "ctx-tabs", role: "tablist" }, node.docs.map((d) => el("a", {
    class: "ctx-tab", role: "tab", href: href.doc(d.path), "aria-selected": String(d.path === path),
  }, [d.label]))) : null;
  const facts = node.meta.filter((m) => !m.values && m.label !== "Day").slice(0, 3).map((m) => el("span", { class: "ctx-fact" }, [
    el("span", { class: "muted" }, [m.label]), m.code ? el("code", {}, [m.value]) : m.value,
  ]));
  return el("aside", { class: "ctx", "data-state": node.state, "aria-label": `${view.lensLabel} item` }, [
    el("div", { class: "ctx-top" }, [
      el("a", { class: "ctx-view", href: href.view(view, node.id) }, [icon("layers", 13), `${view.lensLabel} · ${view.title}`]),
      stateBadge(node.state),
      el("a", { class: "ctx-open", href: href.view(view, node.id), title: "Show in the view" }, [icon("graph", 14), "Show in view"]),
    ]),
    el("div", { class: "ctx-title" }, [node.title, node.tag ? tag(node.tag) : null]),
    facts.length ? el("div", { class: "ctx-facts" }, facts) : null,
    siblings,
    (needs.length || unblocks.length) ? el("div", { class: "ctx-rels" }, [
      needs.length ? el("div", {}, [el("span", { class: "eyebrow" }, ["Depends on"]), el("div", { class: "rel-row" }, links(view, needs))]) : null,
      unblocks.length ? el("div", {}, [el("span", { class: "eyebrow" }, ["Unblocks"]), el("div", { class: "rel-row" }, links(view, unblocks))]) : null,
    ]) : null,
  ]);
}
