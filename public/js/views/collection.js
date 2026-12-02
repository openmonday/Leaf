/* A lens with several views: pick one. */
import { el } from "../dom.js";
import { href } from "../router.js";
import { ring, stateBar } from "../ui/components.js";
import { plural } from "../util.js";
import { STATE_LABEL } from "../model.js";

export function viewCard(view) {
  const { total, counts, done } = view.summary;
  const progress = view.nodes.some((n) => ["done", "ready", "waiting", "active"].includes(n.state));
  const next = view.nodes.find((n) => n.state === "active") || view.nodes.find((n) => n.state === "ready");
  return el("a", { class: "view-card", href: href.view(view) }, [
    el("div", { class: "view-card-top" }, [
      el("div", { class: "view-card-text" }, [
        el("span", { class: "eyebrow" }, [view.lensLabel]),
        el("h3", {}, [view.title]),
        el("code", { class: "view-card-path" }, [view.path || "."]),
      ]),
      progress ? ring(done, total, { size: 52, stroke: 5 }) : el("span", { class: "view-count" }, [String(total)]),
    ]),
    stateBar(counts, total, { height: 5 }),
    el("div", { class: "view-card-foot" }, [
      el("span", {}, [progress ? `${done}/${plural(total, view.noun[0], view.noun[1])} done` : plural(total, view.noun[0], view.noun[1])]),
      next ? el("span", { class: "view-card-next", title: next.title }, [`${STATE_LABEL[next.state]}: ${next.title}`]) : null,
    ]),
  ]);
}

export function renderCollection(host, group) {
  document.title = group.label;
  host.replaceChildren(el("div", { class: "page" }, [
    el("header", { class: "page-head" }, [
      el("span", { class: "eyebrow" }, [group.label]),
      el("h1", {}, [`${plural(group.views.length, "collection")}`]),
    ]),
    el("div", { class: "view-grid" }, group.views.map(viewCard)),
  ]));
}
