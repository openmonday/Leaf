/* One diagnostic block for scanner warnings and Markdown render errors. */

import { S, docsMode, lessonsMode } from "../state.js";
import { actions } from "../actions.js";
import { cmd, el, plural } from "../dom.js";
import { entryForPath } from "../routing/entries.js";
import { hashForEntry } from "../routing/hash.js";
import { lessonTopicHash } from "../lessons/routes.js";

function diagnostics() {
  const ds = [...(S.tree?.diagnostics || [])];
  if (S.mdError && S.doc) {
    ds.unshift({ severity: "error", path: S.doc.path, message: `could not render markdown: ${S.mdError}` });
  }
  return ds;
}

export function diagnosticBlock() {
  const ds = diagnostics();
  if (!ds.length) return null;
  const errors = ds.filter((d) => d.severity === "error").length;
  const warns = ds.length - errors;
  const summary = [errors ? plural(errors, "error") : null, warns ? plural(warns, "warning") : null].filter(Boolean).join(", ");
  return el("details", { class: "diagnostics", open: errors ? "" : null, "data-worst": errors ? "error" : "warn" }, [
    el("summary", {}, [
      el("span", { class: "diag-title" }, [lessonsMode() ? "Lessons check" : docsMode() ? "Docs check" : "Workspace check"]),
      el("span", { class: "diag-count" }, [summary]),
    ]),
    el("ul", {}, ds.map((d) => {
      const target = entryForPath(d.path);
      const topic = lessonsMode() && S.tree.topics.find((item) => item.roadmapPath === d.path);
      const href = lessonsMode() && (topic ? lessonTopicHash(topic) : hashForEntry(target));
      return el("li", { "data-severity": d.severity || "warn" }, [
        el("span", { class: "severity" }, [d.severity === "error" ? "Error" : "Warning"]),
        el("span", { class: "diag-msg" }, [d.message.charAt(0).toUpperCase() + d.message.slice(1)]),
        href ? el("a", { class: "where", href }, [d.path])
          : target ? el("button", { type: "button", class: "where", onclick: () => actions.loadEntry(target) }, [d.path])
            : el("span", { class: "where" }, [d.path]),
      ]);
    })),
    el("p", { class: "diag-hint" }, [
      "Fix the file and this updates by itself. ",
      cmd(lessonsMode() ? "leaf --check .lessons" : docsMode() ? "leaf check --docs <dir>" : "leaf check"),
      " prints the same list.",
    ]),
  ]);
}
