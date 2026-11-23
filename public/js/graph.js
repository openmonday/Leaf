/* Shared dependency graph rendering, interaction, and panel contents. */

import {
  S, issueIndex, key, num, shortState, KIND_LABEL,
} from "./state.js";
import { cmd, el, glyph, svgEl } from "./dom.js";
import { actions } from "./actions.js";
import { articlePanel, graphBody, graphPanel, work } from "./refs.js";
import { applyPanelChrome } from "./panel.js";
import { layoutGraph } from "./graph-layout.js";
import { roadmapForEntry, roadmapNodes } from "./lessons-topic.js";

function taskPresentation(issue, task) {
  const id = key(task.n);
  const st = issueIndex(issue).states.get(id);
  const deps = issueIndex(issue).dependents.get(id) || [];
  const after = task.blockedBy.length && st.kind !== "waiting" ? ` · after ${task.blockedBy.map((b) => num(b)).join(", ")}` : "";
  return {
    kind: st.kind,
    status: task.status,
    path: task.path,
    number: num(task.n),
    completionId: task.path,
    label: st.kind === "waiting" && st.open.length === 1 ? shortState(st) : KIND_LABEL[st.kind],
    listLabel: shortState(st) + after,
    spoken: [
      `${num(task.n)}: ${task.title}.`,
      shortState(st) + ".",
      task.blockedBy.length ? `After ${task.blockedBy.join(", ")}.` : "No blockers.",
      deps.length ? `Unblocks ${deps.map((d) => num(d.n)).join(", ")}.` : "",
    ].join(" "),
  };
}

function graphButton(it, data, reveal, L = null) {
  const { id, node: { title }, layer, y, h } = it;
  const { kind, status, path, number, completionId, label, listLabel, spoken, objective } = data;
  const done = S.justDone.has(completionId);
  const numberLabel = number ? el("span", { class: "node-n" }, [number]) : null;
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
    title: desktop ? (objective ? `${title} — ${objective}` : title) : null,
    "aria-label": desktop || objective ? spoken : null,
    onclick: path ? () => actions.open(path) : () => reveal(id),
  }, desktop ? [
    el("span", { class: "node-top" }, [icon, numberLabel, el("span", { class: "node-state" }, [label])]),
    el("span", { class: "node-title" }, [title]),
    objectiveLabel,
  ] : [
    icon,
    el("span", { class: "list-body" }, [
      el("span", { class: "list-title" }, [numberLabel, number ? " " : null, title]),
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
  canvas.querySelectorAll(".edge").forEach((p) => {
    const lit = Boolean(k) && (p.dataset.from === k || p.dataset.to === k);
    p.classList.toggle("is-lit", lit);
    p.setAttribute("marker-end", `url(#${lit ? "arrow-lit" : p.dataset.state === "done" ? "arrow-done" : "arrow-open"})`);
  });
  canvas.querySelectorAll(".node").forEach((n) => {
    const near = k && (n.dataset.key === k || canvas.querySelector(`.edge.is-lit[data-from="${n.dataset.key}"], .edge.is-lit[data-to="${n.dataset.key}"]`));
    n.classList.toggle("is-near", Boolean(near));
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
  if (next) node.parentElement.querySelector(`.node[data-key="${next.id}"]`)?.focus();
}

// Phone: the same graph as an ordered list, indented by column.
function graphList(items, presentation, reveal) {
  return el("ol", { class: "graph-list" }, items.map((it) =>
    el("li", { style: `--depth:${Math.min(it.layer, 4)}` }, [graphButton(it, presentation.get(it.id), reveal)])));
}

function taskGraph(issue) {
  const tasks = (issue.tasks || []).filter((task) => task.n != null);
  const byId = new Map(tasks.map((task) => [key(task.n), task]));
  return {
    nodes: tasks.map((task) => ({
      id: key(task.n),
      order: Number(task.n),
      title: task.title,
      dependencies: task.blockedBy.map((blocker) => {
        const id = key(blocker);
        return { id, satisfied: byId.get(id)?.status === "done" };
      }),
      busLabel: `after ${num(task.n)}`,
    })),
    presentation: new Map(tasks.map((task) => [key(task.n), taskPresentation(issue, task)])),
    empty: () => el("p", {}, ["No tasks yet. Add Markdown files under ", cmd(`issues/${issue.slug}/tasks/`), "."]),
    cycle: (edges) => `Dependency cycle: ${edges.map((e) => `${num(e.to)} → ${num(e.from)}`).join(", ")} is not drawn. See Workspace check.`,
  };
}

function graphBlock({ nodes, presentation, empty, cycle, topic }) {
  if (!nodes.length) {
    graphPanel.dataset.overflow = "false";
    graphPanel.dataset.atEnd = "true";
    return el("div", { class: "graph graph-empty" }, [empty()]);
  }

  const details = topic && el("div", { class: "roadmap-objective", role: "status" });
  const reveal = (id) => {
    const lesson = presentation.get(id);
    details.replaceChildren(el("strong", {}, [lesson.title]), el("p", {}, [lesson.objective]));
    details.scrollIntoView({ block: "nearest" });
  };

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
    "aria-label": topic ? `${topic.title} lesson roadmap` : "Task dependency graph",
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

/* ---------- graph panel ----------
 * The graph sits above the document, split like an IDE editor and terminal.
 * Opening a task swaps the document only; the graph keeps its layout and
 * scroll, and simply marks the node you are reading. */

function graphSignature(issue) {
  return JSON.stringify([
    issue.slug,
    (issue.tasks || []).map((t) => [t.n, t.title, t.status, t.blockedBy.join(","), S.justDone.has(t.path)]),
  ]);
}

function updateGraphActive() {
  const path = ["task", "lesson"].includes(S.doc?.kind) ? S.doc.path : null;
  graphBody.querySelectorAll(".node, .list-node").forEach((n) => {
    const on = Boolean(path) && n.dataset.path === path;
    n.classList.toggle("is-active", on);
    if (on) n.setAttribute("aria-current", "true");
    else n.removeAttribute("aria-current");
  });
}

function renderGraph(force = false) {
  const issue = S.doc && ["spec", "task", "research"].includes(S.doc.kind) ? S.doc.issue : null;
  const topic = roadmapForEntry(S.doc);
  if (!issue && !topic) {
    work.dataset.panel = "off";
    work.dataset.view = "article";
    graphPanel.hidden = true;
    articlePanel.hidden = false;
    S.graphSig = "";
    applyPanelChrome();
    return;
  }
  const wasOn = work.dataset.panel === "on";
  if (topic && S.doc.kind === "lesson-topic") work.dataset.view = "graph";
  const graphView = work.dataset.view === "graph";
  work.dataset.panel = "on";
  graphPanel.hidden = !graphView;
  articlePanel.hidden = graphView;
  applyPanelChrome();
  if (!graphView) {
    S.graphSig = "";
    return;
  }

  const roadmap = topic && roadmapNodes(topic);
  const sig = roadmap ? JSON.stringify([
    "roadmap", topic.slug, topic.title, roadmap.nodes, [...roadmap.presentation.values()],
    [...roadmap.presentation.values()].map(({ completionId }) => S.justDone.has(completionId)),
  ]) : graphSignature(issue);
  if (!force && wasOn && sig === S.graphSig) {
    updateGraphActive();
    return;
  }
  S.graphSig = sig;
  const before = graphBody.querySelector(".graph-scroll");
  const left = before ? before.scrollLeft : 0;
  const top = graphBody.scrollTop;
  graphBody.replaceChildren(graphBlock(roadmap || taskGraph(issue)));
  requestAnimationFrame(() => {
    const after = graphBody.querySelector(".graph-scroll");
    if (after) after.scrollLeft = left;
    graphBody.scrollTop = top;
  });
  updateGraphActive();
}

export { renderGraph, updateGraphActive };
