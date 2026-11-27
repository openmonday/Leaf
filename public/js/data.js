/* Load the active tree and announce completed tasks or lessons. */

import { S } from "./state.js";
import { num } from "./context/tasks.js";
import { api } from "./api.js";
import { setLive, toast } from "./live.js";
import { finishedLessons } from "./lessons/progress.js";

let request = 0;
let doneTimer;

function markFinished(ids) {
  for (const id of ids) S.justDone.add(id);
  if (!ids.length) return;
  clearTimeout(doneTimer);
  doneTimer = setTimeout(() => S.justDone.clear(), 2400);
}

function allIssues(tree) {
  return tree?.issues || [];
}

async function refreshTree() {
  const seq = ++request;
  const prev = S.tree;
  try {
    const tree = await api("/api/tree");
    if (seq !== request) return false;
    S.tree = tree;
    setLive("up");
  } catch {
    if (seq !== request) return false;
    setLive("down");
    if (!S.tree) {
      S.tree = {
        ok: false, mode: "context", glossary: { exists: false }, map: { records: [] }, issues: [], diagnostics: [],
      };
    }
    return false;
  }

  if (S.tree.mode === "lessons") {
    const finished = finishedLessons(prev, S.tree);
    markFinished(finished.map(({ id }) => id));
    if (finished.length === 1) toast(`Done · ${finished[0].title}`);
    else if (finished.length > 1) toast(`${finished.length} lessons done · ${finished.map(({ title }) => title).join(", ")}`);
  } else if (prev) {
    const prevIssues = allIssues(prev);
    const finished = [];
    for (const issue of allIssues(S.tree)) {
      const old = prevIssues.find((x) => x.slug === issue.slug);
      for (const t of issue.tasks || []) {
        const before = old?.tasks?.find((x) => x.path === t.path);
        if (before && before.status !== "done" && t.status === "done") {
          finished.push(t);
        }
      }
    }
    if (finished.length === 1) toast(`Done · ${num(finished[0].n)} ${finished[0].title}`);
    else if (finished.length > 1) toast(`${finished.length} tasks done · ${finished.map((t) => num(t.n)).join(", ")}`);
    markFinished(finished.map(({ path }) => path));
  }
  return true;
}

export { refreshTree };
