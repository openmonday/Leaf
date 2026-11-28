/* Shared dependency graph rendering, interaction, and panel contents. */

import { S } from "../state.js";
import { issueGraph } from "../context/graph.js";
import { el, glyph, svgEl } from "../dom.js";
import { actions } from "../actions.js";
import { articlePanel, graphBody, graphPanel, work } from "../refs.js";
import { applyPanelChrome } from "../panel.js";
import { layoutGraph } from "./layout.js";
import { roadmapForEntry, roadmapNodes } from "../lessons/graph.js";

function graphButton(it, data, reveal, L = null) {
  const { id, node: { title }, layer, y, h } = it;
  const { kind, status, path, completionId, label, listLabel, spoken, objective } = data;
  const done = S.justDone.has(completionId);
  const unavailable = !path && !reveal;
  const icon = el("span", { class: `node-glyph${done ? " node-check" : ""}` }, [glyph(kind, 14)]);
  const objectiveLabel = objective ? el("span", { class: "node-objective" }, [objective]) : null;
  const desktop = Boolean(L);
  return el("button", {
    type: "button",
    class: `${desktop ? "node" : "list-node"}${done ? " just-done" : ""}`,
    "data-status": desktop ? status : null,
    "data-kind": kind,
    "data-key": id,
    "data-path": path,
    "data-layer": desktop ? String(layer) : null,
    style: desktop ? `left:${L.colX[layer]}px;top:${y - h / 2}px;width:${L.colW[layer]}px;height:${h}px` : null,
    title: desktop ? (objective ? `${title} — ${objective}` : unavailable ? `${title} — no spec available` : title) : null,
    "aria-label": desktop || objective || unavailable ? spoken : null,
    "aria-disabled": unavailable ? "true" : null,
    onclick: path ? () => actions.open(path) : reveal ? () => reveal(id) : null,
  }, desktop ? [
    el("span", { class: "node-top" }, [icon, el("span", { class: "node-state" }, [label])]),
    el("span", { class: "node-title" }, [title]),
    objectiveLabel,
  ] : [
    icon,
    el("span", { class: "list-body" }, [
      el("span", { class: "list-title" }, [title]),
      el("span", { class: "list-sub" }, [listLabel ?? label]),
      objectiveLabel,
    ]),
  ]);
}

function graphSvg(L) {
  const svg = svgEl("svg", {
    width: L.Wtot, height: L.H, viewBox: `0 0 ${L.Wtot} ${L.H}`, "aria-hidden": "true",
  });
  const defs = svgEl("defs");
  for (const id of ["arrow-open", "arrow-done", "arrow-lit"]) {
    defs.append(svgEl("marker", {
      id, class: id, viewBox: "0 0 8 8", refX: "7.5", refY: "4",
      markerWidth: "7", markerHeight: "7", markerUnits: "userSpaceOnUse", orient: "auto",
    }, [svgEl("path", { d: "M0,0.6 L7.5,4 L0,7.4 Z" })]));
  }
  svg.append(defs);
  // Satisfied edges first so open ones draw on top.
  const sorted = [...L.edges].sort((a, b) => Number(b.satisfied) - Number(a.satisfied));
  for (const e of sorted) {
    svg.append(svgEl("path", {
      class: "edge",
      "data-from": e.from,
      "data-to": e.to,
      "data-state": e.satisfied ? "done" : "open",
      d: e.d,
      "marker-end": `url(#${e.satisfied ? "arrow-done" : "arrow-open"})`,
    }));
  }
  for (const e of L.edges) {
    if (!e.label) continue;
    svg.append(svgEl("text", {
      class: "edge-label", x: e.label.x, y: e.label.y, "text-anchor": "middle",
    }, [document.createTextNode(e.label.text)]));
  }
  return svg;
}

function lightEdges(canvas, k) {
  canvas.classList.toggle("is-tracing", Boolean(k));
  const near = new Set(k ? [k] : []);
  canvas.querySelectorAll(".edge").forEach((p) => {
    const { from, to, state } = p.dataset;
    const lit = Boolean(k) && (from === k || to === k);
    if (lit) {
      near.add(from);
      near.add(to);
    }
    p.classList.toggle("is-lit", lit);
    p.setAttribute("marker-end", `url(#${lit ? "arrow-lit" : state === "done" ? "arrow-done" : "arrow-open"})`);
  });
  canvas.querySelectorAll(".node").forEach((n) => {
    n.classList.toggle("is-near", near.has(n.dataset.key));
  });
}

// Arrow keys walk the graph: ←/→ follow dependencies, ↑/↓ move within a column.
function graphKeys(ev, L) {
  const node = ev.target.closest?.(".node");
  if (!node) return;
  const it = L.items.get(node.dataset.key);
  const nodesIn = (layer) => (L.layers[layer] || []).filter((x) => !x.dummy);
  const nearest = (list) => list.filter(Boolean).sort((a, b) => Math.abs(a.y - it.y) - Math.abs(b.y - it.y))[0];
  let next = null;
  if (ev.key === "ArrowRight") next = nearest(L.edges.filter((e) => e.from === it.id).map((e) => L.items.get(e.to)));
  else if (ev.key === "ArrowLeft") next = nearest(L.edges.filter((e) => e.to === it.id).map((e) => L.items.get(e.from)));
  else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    const col = nodesIn(it.layer);
    next = col[col.indexOf(it) + (ev.key === "ArrowDown" ? 1 : -1)];
  } else return;
  ev.preventDefault();
  if (next) node.parentElement.querySelector(`.node[data-key="${CSS.escape(next.id)}"]`)?.focus();
}

// Phone: the same graph as an ordered list, indented by column.
function graphList(items, presentation, reveal) {
  return el("ol", { class: "graph-list" }, items.map((it) =>
    el("li", { style: `--depth:${Math.min(it.layer, 4)}` }, [graphButton(it, presentation.get(it.id), reveal)])));
}

function graphBlock({ nodes, presentation, empty, cycle, topic }) {
  if (!nodes.length) {
    graphPanel.dataset.overflow = "false";
    graphPanel.dataset.atEnd = "true";
    return el("div", { class: "graph graph-empty" }, [empty()]);
  }

  const details = topic && el("div", { class: "roadmap-objective", role: "status" });
  const reveal = topic && ((id) => {
    const lesson = presentation.get(id);
    details.replaceChildren(el("strong", {}, [lesson.title]), el("p", {}, [lesson.objective]));
    details.scrollIntoView({ block: "nearest" });
  });

  const cs = getComputedStyle(graphBody);
  const availW = Math.max(360, graphBody.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  const availH = Math.max(220, graphBody.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 6);
  const L = layoutGraph(nodes, availW, availH);
  const items = L.layers.flatMap((l) => l.filter((it) => !it.dummy));
  const canvas = el("div", { class: "graph-canvas", style: `width:${L.Wtot}px;height:${L.H}px` }, [
    graphSvg(L),
    ...items.map((it) => graphButton(it, presentation.get(it.id), reveal, L)),
  ]);
  canvas.style.marginLeft = `${Math.max(0, Math.round((availW - L.Wtot) / 2))}px`;
  canvas.style.marginTop = `${Math.max(0, Math.round((availH - L.H) / 2))}px`;

  const trace = (ev) => {
    const n = ev.target.closest?.(".node");
    lightEdges(canvas, n ? n.dataset.key : null);
  };
  canvas.addEventListener("mouseover", trace);
  canvas.addEventListener("focusin", trace);
  canvas.addEventListener("mouseleave", () => lightEdges(canvas, null));
  canvas.addEventListener("focusout", (ev) => { if (!canvas.contains(ev.relatedTarget)) lightEdges(canvas, null); });
  canvas.addEventListener("keydown", (ev) => graphKeys(ev, L));

  const scroll = el("div", { class: "graph-scroll", tabindex: "-1" }, [canvas]);

  const block = el("div", {
    class: topic ? "graph roadmap-graph" : "graph",
    "aria-label": topic ? `${topic.title} lesson roadmap` : "Issue blocker graph",
  }, [
    details,
    scroll,
    graphList(items, presentation, reveal),
    L.back.length && cycle ? el("p", { class: "graph-note" }, [el("span", { class: "graph-warn" }, [cycle(L.back)])]) : null,
  ]);

  const measure = () => {
    const over = scroll.scrollWidth > scroll.clientWidth + 2;
    graphPanel.dataset.overflow = String(over);
    graphPanel.dataset.atEnd = String(scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 2);
  };
  scroll.addEventListener("scroll", measure, { passive: true });
  new ResizeObserver(measure).observe(scroll);
  return block;
}

/* ---------- graph panel ---------- */

function updateGraphActive() {
  const path = S.doc?.kind === "lesson" ? S.doc.path : null;
  graphBody.querySelectorAll(".node, .list-node").forEach((n) => {
    const on = Boolean(path) && n.dataset.path === path;
    n.classList.toggle("is-active", on);
    if (on) n.setAttribute("aria-current", "true");
    else n.removeAttribute("aria-current");
  });
}

function renderGraph(force = false) {
  const issuesOverview = S.doc?.kind === "issues-overview";
  const topic = roadmapForEntry(S.doc);
  if (!issuesOverview && !S.doc?.issue && !topic) {
    work.dataset.panel = "off";
    work.dataset.view = "article";
    graphPanel.hidden = true;
    articlePanel.hidden = false;
    S.graphSig = "";
    applyPanelChrome();
    return;
  }
  const graphView = issuesOverview || Boolean(topic && (S.doc.kind === "lesson-topic" || work.dataset.view === "graph"));
  work.dataset.view = graphView ? "graph" : "article";
  work.dataset.panel = "on";
  graphPanel.hidden = !graphView;
  articlePanel.hidden = graphView;
  applyPanelChrome();
  if (!graphView) {
    S.graphSig = "";
    return;
  }

  const graph = topic ? roadmapNodes(topic) : issueGraph(S.tree.issues || []);
  const presentation = [...graph.presentation.values()];
  const sig = JSON.stringify([
    topic ? ["roadmap", topic.slug, topic.title] : "issues", graph.nodes, presentation,
    presentation.map(({ completionId }) => S.justDone.has(completionId)),
  ]);
  if (!force && sig === S.graphSig) {
    updateGraphActive();
    return;
  }
  S.graphSig = sig;
  const before = graphBody.querySelector(".graph-scroll");
  const left = before ? before.scrollLeft : 0;
  const top = graphBody.scrollTop;
  graphBody.replaceChildren(graphBlock(graph));
  requestAnimationFrame(() => {
    const after = graphBody.querySelector(".graph-scroll");
    if (after) after.scrollLeft = left;
    graphBody.scrollTop = top;
  });
  updateGraphActive();
}

export { renderGraph };
