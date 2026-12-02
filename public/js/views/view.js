/* One view: header, summary, presentation switcher, body, and node details. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href, setQuiet } from "../router.js";
import { nodeOf, STATE_LABEL } from "../model.js";
import { legend, ring, stateBar } from "../ui/components.js";
import { daysBetween, fmtDay, plural, relDay, storage, store, today } from "../util.js";
import { renderCards } from "./cards.js";
import { renderDetail } from "./detail.js";
import { diagnosticsPanel } from "./diagnostics.js";
import { renderGraph } from "./graph.js";
import { renderList } from "./list.js";
import { renderSchedule } from "./schedule.js";

const PRESENTATIONS = {
  graph: { label: "Graph", icon: "graph", render: null },
  list: { label: "List", icon: "list", render: renderList },
  schedule: { label: "Schedule", icon: "calendar", render: renderSchedule },
  cards: { label: "Cards", icon: "grid", render: renderCards },
};

const narrow = () => matchMedia("(max-width: 760px)").matches;
let observer = null;

export function chooseMode(view, requested) {
  const ok = (m) => view.presentations.includes(m);
  const mode = [requested, storage(`folio.mode.${view.id}`), view.presentations[0]].find((m) => m && ok(m));
  return mode === "graph" && narrow() && ok("list") ? "list" : mode;
}

function switcher(view, mode, selected) {
  if (view.presentations.length < 2) return null;
  return el("div", { class: "segmented", role: "tablist", "aria-label": "Presentation" }, view.presentations.map((p) => el("a", {
    class: "seg", role: "tab", "aria-selected": String(p === mode), href: href.view(view, selected, p),
    onclick: () => store(`folio.mode.${view.id}`, p),
    title: PRESENTATIONS[p].label,
  }, [icon(PRESENTATIONS[p].icon, 15), PRESENTATIONS[p].label])));
}

function summaryBlock(view) {
  const { total, counts, done } = view.summary;
  const parts = ["done", "active", "ready", "waiting", "breach", "unknown", "skipped", "dropped"]
    .filter((k) => counts[k]).map((k) => `${counts[k]} ${STATE_LABEL[k].toLowerCase()}`);
  const progress = view.nodes.some((n) => ["done", "ready", "waiting", "active"].includes(n.state));
  return el("div", { class: "view-summary" }, [
    progress ? ring(done, total, { size: 60 }) : el("span", { class: "ring-wrap view-count" }, [String(total)]),
    el("div", { class: "view-summary-text" }, [
      el("strong", {}, [progress ? `${done} of ${plural(total, view.noun[0], view.noun[1])} done` : plural(total, view.noun[0], view.noun[1])]),
      el("span", { class: "muted" }, [parts.join(" · ")]),
      stateBar(counts, total, { height: 6 }),
    ]),
  ]);
}

function deadlineChip(plan) {
  if (!plan?.deadline) return null;
  const d = daysBetween(today(), plan.deadline);
  const tone = plan.status === "done" ? "done" : d < 0 ? "late" : d <= 1 ? "soon" : "ok";
  const text = plan.status === "done" ? "Completed" : d < 0 ? `${-d} ${-d === 1 ? "day" : "days"} past deadline` : d === 0 ? "Due today" : `${plural(d, "day")} left`;
  return el("span", { class: "deadline", "data-tone": tone, title: `Deadline ${plan.deadline}` }, [icon("flag", 13), `${fmtDay(plan.deadline)} · ${text}`]);
}

function planPanel(view) {
  const { plan } = view;
  if (!plan || (!plan.outcome && !plan.doneTest)) return null;
  const block = (label, text) => {
    const p = el("p", { class: "plan-text", title: "Click to expand" }, [text]);
    p.addEventListener("click", () => p.classList.toggle("is-open"));
    return el("div", {}, [el("span", { class: "eyebrow" }, [label]), p]);
  };
  return el("div", { class: "plan-panel" }, [
    plan.outcome ? block("Outcome", plan.outcome) : null,
    plan.doneTest ? block("Done when", plan.doneTest) : null,
  ]);
}

function reviewsPanel(view) {
  const items = view.reviews;
  if (!items?.length) return null;
  const now = today();
  const due = items.filter((i) => i.due <= now).sort((a, b) => (a.due < b.due ? -1 : 1));
  const boxes = [1, 2, 3, 4, 5].map((b) => items.filter((i) => Math.min(5, i.box) === b).length);
  const max = Math.max(1, ...boxes);
  return el("div", { class: "reviews-panel" }, [
    el("div", { class: "reviews-head" }, [
      el("span", { class: "eyebrow" }, [icon("repeat", 12), " Spaced review"]),
      el("strong", {}, [due.length ? `${due.length} due` : "Nothing due"]),
    ]),
    el("div", { class: "boxes", role: "img", "aria-label": `Leitner boxes: ${boxes.join(", ")}` }, boxes.map((n, i) => el("div", { class: "box" }, [
      el("i", { style: { height: `${Math.max(4, (n / max) * 36)}px` }, "data-empty": String(!n) }),
      el("span", {}, [String(i + 1)]),
    ]))),
    due.length ? el("ul", { class: "due-list" }, due.slice(0, 4).map((item) => {
      const node = nodeOf(view, item.node);
      return el("li", {}, [el("a", { href: href.view(view, item.node, "list") }, [node?.title || item.node]), el("span", { class: "muted" }, [relDay(item.due, now)])]);
    })) : null,
  ]);
}

function statesLegend(view) {
  const present = ["done", "active", "ready", "waiting", "skipped", "dropped", "unknown"].filter((s) => view.summary.counts[s]);
  return present.length > 1 ? legend(present) : null;
}

function viewDiagnostics(view) {
  const paths = new Set([view.path, ...view.nodes.flatMap((n) => n.docs.map((d) => d.path))]);
  return diagnosticsPanel((S.model?.diagnostics || []).filter((d) => paths.has(d.path)), { title: "Problems in this view" });
}

export function renderViewPage(host, view, route) {
  observer?.disconnect();
  const mode = chooseMode(view, route.mode);
  const selected = route.node && nodeOf(view, route.node) ? route.node : null;
  const node = selected && nodeOf(view, selected);
  const ctx = {
    selected,
    justDone: S.justDone,
    onSelect: (id) => { setQuiet(href.view(view, id === selected ? null : id, mode)); window.dispatchEvent(new HashChangeEvent("hashchange")); },
  };

  const body = el("div", { class: `view-body mode-${mode}` });
  const detailHost = el("div", { class: "detail-host", hidden: !node });
  const lens = el("a", { class: "crumb", href: href.lens(view.lens) }, [view.lensLabel]);
  const plan = planPanel(view);
  const reviews = reviewsPanel(view);

  host.replaceChildren(el("div", { class: `view-page${node ? " has-detail" : ""}`, "data-mode": mode }, [
    el("header", { class: "view-head" }, [
      view.title === view.lensLabel ? null : el("nav", { class: "crumbs", "aria-label": "Breadcrumb" }, [lens, icon("chevron", 12), el("span", {}, [view.title])]),
      el("div", { class: "view-title-row" }, [
        el("div", {}, [el("h1", {}, [view.title]), el("p", { class: "view-sub" }, [
          el("code", {}, [view.path || "."]), deadlineChip(view.plan),
        ])]),
        switcher(view, mode, selected),
      ]),
      el("div", { class: `view-meta${reviews ? " has-reviews" : ""}` }, [summaryBlock(view), reviews]),
      plan,
      viewDiagnostics(view),
    ]),
    el("div", { class: "view-main" }, [el("div", { class: "view-canvas" }, [body, mode === "graph" || mode === "list" ? statesLegend(view) : null]), detailHost]),
  ]));

  if (node) {
    detailHost.append(renderDetail(view, node, {
      mode, reviews: view.reviews,
      onClose: () => { setQuiet(href.view(view, null, mode)); window.dispatchEvent(new HashChangeEvent("hashchange")); },
    }));
  }

  const draw = () => {
    if (mode === "graph") {
      const canvas = body.parentElement;
      const width = canvas.clientWidth - 2;
      const height = Math.max(320, window.innerHeight - canvas.getBoundingClientRect().top - 40);
      body.replaceChildren(view.nodes.length ? renderGraph(view, { ...ctx, width, height }) : el("p", { class: "muted pad" }, ["Nothing to draw."]));
    } else {
      body.replaceChildren(PRESENTATIONS[mode].render(view, ctx));
    }
  };
  draw();
  if (mode === "graph") {
    let lastW = body.parentElement.clientWidth;
    observer = new ResizeObserver(() => {
      const w = body.parentElement.clientWidth;
      if (Math.abs(w - lastW) > 8) { lastW = w; draw(); }
    });
    observer.observe(body.parentElement);
  }
  document.title = `${view.title} · ${S.model?.app ?? ""}`;
  requestAnimationFrame(() => {
    const sel = body.querySelector(".is-selected");
    if (sel) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
