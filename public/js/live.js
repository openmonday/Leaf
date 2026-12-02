/* Server-sent change events, toasts, and "this just finished" detection. */
import { S } from "./state.js";
import { el } from "./dom.js";
import { flashLive, setLiveState } from "./ui/topbar.js";

let toastTimer = null;
export function toast(text) {
  let node = document.querySelector(".toast");
  if (!node) {
    node = el("div", { class: "toast", role: "status", "aria-live": "polite" });
    document.body.append(node);
  }
  node.textContent = text;
  node.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("is-on"), 3600);
}

const stateMap = (model) => {
  const map = new Map();
  for (const view of model?.views || []) for (const n of view.nodes) map.set(`${view.id}#${n.id}`, { state: n.state, title: n.title, view: view.title });
  return map;
};

/** Nodes that were not done before and are now: celebrate them. */
export function announceFinished(prev, next) {
  if (!prev) return;
  const before = stateMap(prev);
  const finished = [];
  for (const [key, now] of stateMap(next)) {
    const was = before.get(key);
    if (was && was.state !== "done" && now.state === "done") finished.push({ key, ...now });
  }
  if (!finished.length) return;
  S.justDone = new Set(finished.map((f) => f.key));
  setTimeout(() => S.justDone.clear(), 2800);
  toast(finished.length === 1 ? `Done · ${finished[0].title}` : `${finished.length} done · ${finished.map((f) => f.title).join(", ")}`);
}

export function connectEvents(onChange) {
  const es = new EventSource("/api/events");
  es.onopen = () => setLiveState("up");
  es.onerror = () => setLiveState("stale");
  es.onmessage = (ev) => {
    try {
      if (JSON.parse(ev.data).type === "change") { flashLive(); onChange(); }
    } catch { /* ignore malformed events */ }
  };
  return es;
}

export { setLiveState };
