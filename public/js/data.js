/* Load the active tree and announce completed issues or lessons. */

import { S } from "./state.js";
import { finishedIssues, issueCompletionId } from "./context/issues.js";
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
        ok: false, mode: "context", glossary: { exists: false }, map: { moduleFiles: [] }, issues: [], diagnostics: [],
      };
    }
    return false;
  }

  if (S.tree.mode === "lessons") {
    const finished = finishedLessons(prev, S.tree);
    markFinished(finished.map(({ id }) => id));
    if (finished.length === 1) toast(`Done · ${finished[0].title}`);
    else if (finished.length > 1) toast(`${finished.length} lessons done · ${finished.map(({ title }) => title).join(", ")}`);
  } else if (S.tree.mode === "context" && prev) {
    const finished = finishedIssues(prev, S.tree);
    markFinished(finished.map(({ slug }) => issueCompletionId(slug)));
    if (finished.length === 1) toast(`Done · ${finished[0].title}`);
    else if (finished.length > 1) toast(`${finished.length} issues done · ${finished.map(({ title }) => title).join(", ")}`);
  }
  return true;
}

export { refreshTree };
