/* Schedule presentation: one row per day from start to deadline, with units
 * planned for the day and reviews that fall due on it. */
import { el, icon } from "../dom.js";
import { STATE_LABEL } from "../model.js";
import { glyph, tag } from "../ui/components.js";
import { addDays, daysBetween, fmtDay, plural, relDay, today, weekday } from "../util.js";

function unitChip(view, node, { selected, onSelect, overdue }) {
  return el("button", {
    type: "button",
    class: `sched-unit${selected === node.id ? " is-selected" : ""}${overdue ? " is-overdue" : ""}`,
    "data-state": node.state,
    title: node.summary || node.title,
    onclick: () => onSelect(node.id),
  }, [
    glyph(node.state, 14),
    el("span", { class: "sched-title" }, [node.title]),
    node.tag ? tag(node.tag) : null,
    node.group ? el("span", { class: "sched-module" }, [node.group]) : null,
    overdue ? el("span", { class: "sched-late" }, ["overdue"]) : null,
  ]);
}

function reviewChip(view, item, node, { onSelect }) {
  return el("button", { type: "button", class: "sched-review", title: `Review · box ${item.box}`, onclick: () => onSelect(node.id) }, [
    icon("repeat", 13), el("span", {}, [node.title]), el("span", { class: "sched-box" }, [`box ${item.box}`]),
  ]);
}

export function renderSchedule(view, ctx) {
  const now = today();
  const days = view.nodes.map((n) => n.day).filter(Boolean).sort();
  if (!days.length) return el("p", { class: "muted pad" }, ["No unit has a day yet."]);
  const start = view.plan?.start && view.plan.start < days[0] ? view.plan.start : days[0];
  const lastUnit = days[days.length - 1];
  const end = view.plan?.deadline && view.plan.deadline > lastUnit ? view.plan.deadline : lastUnit;
  const reviewsByDay = new Map();
  for (const item of view.reviews || []) {
    if (!reviewsByDay.has(item.due)) reviewsByDay.set(item.due, []);
    reviewsByDay.get(item.due).push(item);
  }
  const lastReview = Math.max(...[...reviewsByDay.keys()].map((d) => daysBetween(end, d)), 0);

  const rows = [];
  const span = Math.min(daysBetween(start, end) + Math.min(lastReview, 14), 120);
  for (let i = 0; i <= span; i += 1) {
    const date = addDays(start, i);
    const units = view.nodes.filter((n) => n.day === date);
    const reviews = reviewsByDay.get(date) || [];
    const isToday = date === now;
    const isDeadline = date === view.plan?.deadline;
    const doneCount = units.filter((u) => u.state === "done" || u.state === "skipped").length;
    rows.push(el("li", { class: `sched-day${isToday ? " is-today" : ""}${date < now ? " is-past" : ""}${!units.length && !reviews.length ? " is-empty" : ""}` }, [
      el("div", { class: "sched-date" }, [
        el("span", { class: "sched-wd" }, [weekday(date)]),
        el("span", { class: "sched-num" }, [fmtDay(date)]),
        isToday ? el("span", { class: "pill" }, ["Today"]) : el("span", { class: "sched-rel" }, [relDay(date, now)]),
        isDeadline ? el("span", { class: "pill pill-flag" }, [icon("flag", 11), "Deadline"]) : null,
      ]),
      el("div", { class: "sched-body" }, [
        units.length ? el("div", { class: "sched-progress" }, [`${doneCount}/${units.length} ${units.length === 1 ? "unit" : "units"}`]) : null,
        el("div", { class: "sched-units" }, [
          ...units.map((n) => unitChip(view, n, { ...ctx, overdue: date < now && n.state !== "done" && n.state !== "skipped" && n.state !== "dropped" })),
          ...reviews.map((item) => {
            const node = view.nodes.find((n) => n.id === item.node);
            return node ? reviewChip(view, item, node, ctx) : null;
          }),
        ]),
      ]),
    ]));
  }
  const loose = view.nodes.filter((n) => !n.day);
  return el("div", { class: "schedule-view" }, [
    el("ol", { class: "sched" }, rows),
    loose.length ? el("section", { class: "sched-loose" }, [
      el("h3", {}, [`Unscheduled · ${plural(loose.length, "unit")}`]),
      el("div", { class: "sched-units" }, loose.map((n) => unitChip(view, n, { ...ctx, overdue: false }))),
    ]) : null,
    el("p", { class: "legend-note" }, [icon("repeat", 12), " dashed chips are spaced reviews falling due that day · ", STATE_LABEL.done, " units dim."]),
  ]);
}
