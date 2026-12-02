/* Presentational components shared by every view. Each takes plain data and
 * returns a DOM node; none reads page state or touches the router. */
import { el, icon, svg } from "../dom.js";
import { STATE_LABEL } from "../model.js";

/** A small status glyph; shape (not just colour) carries the state. */
export function glyph(kind, size = 14) {
  const s = svg("svg", {
    class: "glyph", "data-kind": kind, viewBox: "0 0 16 16",
    width: size, height: size, "aria-hidden": "true", focusable: "false",
  });
  const ring = (cls = "") => svg("circle", { cx: 8, cy: 8, r: 6.25, class: `g-ring${cls}` });
  switch (kind) {
    case "done":
    case "ok":
      s.append(svg("circle", { cx: 8, cy: 8, r: 7, class: "g-fill" }), svg("path", { d: "M4.9 8.2l2.1 2.1 4.2-4.5", class: "g-knock" }));
      break;
    case "active":
      s.append(ring(), svg("path", { d: "M8 3.5a4.5 4.5 0 0 1 0 9z", class: "g-fill" }));
      break;
    case "ready":
      s.append(ring(), svg("circle", { cx: 8, cy: 8, r: 2.2, class: "g-fill" }));
      break;
    case "waiting":
      s.append(ring(" g-dash"));
      break;
    case "breach":
      s.append(svg("circle", { cx: 8, cy: 8, r: 7, class: "g-fill" }), svg("path", { d: "M8 4.4v4.2M8 11.1h.01", class: "g-knock" }));
      break;
    case "skipped":
    case "dropped":
      s.append(ring(" g-dash"), svg("path", { d: "M5 8h6", class: "g-ring", fill: "none" }));
      break;
    default:
      s.append(ring(" g-dash"), svg("circle", { cx: 8, cy: 8, r: 1.5, class: "g-fill" }));
  }
  return s;
}

export function stateBadge(state, label = STATE_LABEL[state] || state) {
  return el("span", { class: "state-badge", "data-state": state }, [glyph(state, 12), label]);
}

export function badge(text, tone = "neutral", ic = null) {
  return el("span", { class: "badge", "data-tone": tone }, [ic ? icon(ic, 12) : null, text]);
}

/** A unit's kind (concept / lab / test …). Known kinds get their own colour. */
export function tag(text) {
  return el("span", { class: "tag", "data-tag": String(text).toLowerCase() }, [text]);
}

export function chip(text, { code = false, title } = {}) {
  return el("span", { class: `chip${code ? " is-code" : ""}`, title }, [text]);
}

/** Circular progress. `value` and `total` are counts; the centre shows the percent. */
export function ring(value, total, { size = 56, stroke = 5, label = true } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total ? Math.min(1, value / total) : 0;
  const s = svg("svg", { class: "ring", viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: "img", "aria-label": `${Math.round(frac * 100)} percent` });
  s.append(
    svg("circle", { class: "ring-track", cx: size / 2, cy: size / 2, r, "stroke-width": stroke, fill: "none" }),
    svg("circle", {
      class: "ring-bar", cx: size / 2, cy: size / 2, r, "stroke-width": stroke, fill: "none",
      "stroke-dasharray": `${(c * frac).toFixed(2)} ${c.toFixed(2)}`, "stroke-linecap": "round",
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }),
  );
  const wrap = el("span", { class: "ring-wrap", style: { width: `${size}px`, height: `${size}px` } }, [s]);
  if (label) wrap.append(el("span", { class: "ring-label" }, [`${Math.round(frac * 100)}%`]));
  return wrap;
}

const BAR_ORDER = ["done", "skipped", "active", "ready", "waiting", "unknown", "dropped", "ok", "breach"];

/** A stacked bar of node states. */
export function stateBar(counts, total, { height = 6 } = {}) {
  const bar = el("div", { class: "state-bar", role: "img", style: { height: `${height}px` }, "aria-label": BAR_ORDER.filter((k) => counts[k]).map((k) => `${counts[k]} ${STATE_LABEL[k]}`).join(", ") });
  for (const key of BAR_ORDER) {
    if (!counts[key] || !total) continue;
    bar.append(el("i", { "data-state": key, style: { flexGrow: String(counts[key]) }, title: `${counts[key]} ${STATE_LABEL[key]}` }));
  }
  return bar;
}

export function stat({ label, value, hint, ic, tone, href }) {
  return el(href ? "a" : "div", { class: "stat", "data-tone": tone, href }, [
    el("div", { class: "stat-head" }, [ic ? icon(ic, 15) : null, el("span", {}, [label])]),
    el("div", { class: "stat-value" }, [String(value)]),
    hint ? el("div", { class: "stat-hint" }, [hint]) : null,
  ]);
}

export function legend(states) {
  return el("ul", { class: "legend", "aria-label": "Legend" }, states.map((s) =>
    el("li", {}, [glyph(s, 12), STATE_LABEL[s]])));
}

export function empty(title, text, ic = "sparkle") {
  return el("div", { class: "empty-state" }, [
    el("div", { class: "empty-icon" }, [icon(ic, 22)]),
    el("h2", {}, [title]),
    text ? el("p", {}, [text]) : null,
  ]);
}

export function section(title, body, { aside, id } = {}) {
  return el("section", { class: "section", id }, [
    el("header", { class: "section-head" }, [el("h2", {}, [title]), aside || null]),
    body,
  ]);
}

export function kbd(text) {
  return el("kbd", {}, [text]);
}
