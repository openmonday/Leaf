/* Scanner findings, as a collapsible list that links to the offending file. */
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { hasDoc } from "../model.js";
import { plural } from "../util.js";

export function diagnosticsPanel(list, { title = "Workspace check", open = false } = {}) {
  if (!list.length) return null;
  const errors = list.filter((d) => d.severity === "error").length;
  const warns = list.length - errors;
  const summary = [errors ? plural(errors, "error") : null, warns ? plural(warns, "warning") : null].filter(Boolean).join(" · ");
  return el("details", { class: "diagnostics", "data-worst": errors ? "error" : "warn", open: open || errors ? "" : null }, [
    el("summary", {}, [icon("alert", 15), el("span", { class: "diag-title" }, [title]), el("span", { class: "diag-count" }, [summary])]),
    el("ul", {}, list.map((d) => el("li", { "data-severity": d.severity }, [
      el("span", { class: "severity" }, [d.severity === "error" ? "Error" : "Warning"]),
      el("span", { class: "diag-msg" }, [d.message.charAt(0).toUpperCase() + d.message.slice(1)]),
      hasDoc(d.path) ? el("a", { class: "where", href: href.doc(d.path) }, [d.path]) : el("span", { class: "where" }, [d.path]),
    ]))),
  ]);
}
