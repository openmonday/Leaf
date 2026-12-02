/* Side panel for the selected node: facts, relations, and its documents. */
import { el, icon } from "../dom.js";
import { dependentsOf, nodeOf, STATE_LABEL } from "../model.js";
import { href } from "../router.js";
import { badge, glyph, stateBadge, tag } from "../ui/components.js";

function relation(view, ids, mode) {
  return el("ul", { class: "rel-list" }, ids.map((id) => {
    const n = nodeOf(view, id);
    return el("li", {}, [n
      ? el("a", { href: href.view(view, id, mode), class: "rel" }, [glyph(n.state, 13), el("span", {}, [n.title])])
      : el("span", { class: "rel is-missing", title: "Not found" }, [glyph("unknown", 13), el("span", {}, [id])])]);
  }));
}

function fact(m) {
  return el("div", { class: "fact" }, [
    el("dt", {}, [m.label]),
    el("dd", {}, m.values
      ? m.values.map((v) => el("div", { class: m.code ? "fact-line is-code" : "fact-line" }, [v]))
      : [m.code ? el("code", {}, [m.value]) : String(m.value)]),
  ]);
}

export function renderDetail(view, node, { mode, onClose, reviews }) {
  const needs = node.deps;
  const unblocks = dependentsOf(view, node.id).map((n) => n.id);
  const review = reviews?.find((r) => r.node === node.id);
  return el("aside", { class: "detail", "aria-label": `Details for ${node.title}` }, [
    el("header", { class: "detail-head" }, [
      stateBadge(node.state),
      el("button", { type: "button", class: "icon-btn", title: "Close (Esc)", "aria-label": "Close details", onclick: onClose }, [icon("x", 16)]),
    ]),
    el("h2", { class: "detail-title" }, [node.title]),
    el("code", { class: "detail-id" }, [node.id]),
    node.summary ? el("p", { class: "detail-summary" }, [node.summary]) : null,
    (node.tag || node.badges?.length) ? el("div", { class: "detail-badges" }, [
      node.tag ? tag(node.tag) : null,
      ...(node.badges || []).map((b) => badge(b.text, b.tone)),
    ]) : null,
    node.state === "waiting" && node.open?.length ? el("p", { class: "detail-wait" }, [
      icon("clock", 14), `Waiting on ${node.open.join(", ")}`,
    ]) : null,
    review ? el("p", { class: "detail-wait is-review" }, [icon("repeat", 14), `Review due ${review.due} · box ${review.box}`]) : null,
    node.docs.length ? el("div", { class: "detail-docs" }, node.docs.map((d, i) => el("a", {
      class: `btn${i === 0 ? " btn-primary" : ""}`, href: href.doc(d.path), title: d.path,
    }, [icon(i === 0 ? "book" : "file", 14), d.label]))) : el("p", { class: "muted small" }, ["No document yet."]),
    node.meta.length ? el("dl", { class: "facts" }, node.meta.map(fact)) : null,
    needs.length ? el("section", { class: "detail-sec" }, [
      el("h3", {}, [needs.length === 1 ? "Depends on" : `Depends on · ${needs.length}`]), relation(view, needs, mode),
    ]) : null,
    unblocks.length ? el("section", { class: "detail-sec" }, [
      el("h3", {}, [`Unblocks · ${unblocks.length}`]), relation(view, unblocks, mode),
    ]) : null,
    !needs.length && !unblocks.length ? el("p", { class: "muted small" }, [`No dependencies. ${STATE_LABEL[node.state] || ""}.`]) : null,
  ]);
}
