/* Adapt an issue to the shared graph's node and presentation model. */

import { issueIndex, key, num, shortState, KIND_LABEL } from "./tasks.js";
import { cmd, el } from "../dom.js";

function taskPresentation({ states, dependents }, task) {
  const id = key(task.n);
  const st = states.get(id);
  const deps = dependents.get(id) || [];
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

export function taskGraph(issue) {
  const tasks = (issue.tasks || []).filter((task) => task.n != null);
  const index = issueIndex(issue);
  return {
    nodes: tasks.map((task) => ({
      id: key(task.n),
      order: Number(task.n),
      title: task.title,
      dependencies: task.blockedBy.map((blocker) => {
        const id = key(blocker);
        return { id, satisfied: index.byN.get(id)?.status === "done" };
      }),
      busLabel: `after ${num(task.n)}`,
    })),
    presentation: new Map(tasks.map((task) => [key(task.n), taskPresentation(index, task)])),
    empty: () => el("p", {}, ["No tasks yet. Add Markdown files under ", cmd(`issues/${issue.slug}/tasks/`), "."]),
    cycle: (edges) => `Dependency cycle: ${edges.map((e) => `${num(e.to)} → ${num(e.from)}`).join(", ")} is not drawn. See Workspace check.`,
  };
}
