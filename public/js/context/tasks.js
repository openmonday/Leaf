/* Derived Context task states and dependency indexes. */

const num = (n) => String(n).padStart(2, "0");
const key = (n) => String(Number(n));

// "Waiting" = pending with open blockers; "Dropped" = removed from the plan.

const KIND_LABEL = {
  done: "Done",
  active: "In progress",
  ready: "Ready",
  waiting: "Waiting",
  dropped: "Dropped",
  unknown: "Unknown status",
};

const indexCache = new WeakMap();
function issueIndex(issue) {
  let idx = indexCache.get(issue);
  if (idx) return idx;
  const tasks = issue.tasks || [];
  const byN = new Map(tasks.filter((t) => t.n != null).map((t) => [key(t.n), t]));
  const dependents = new Map();
  for (const t of tasks) {
    for (const b of t.blockedBy) {
      const k = key(b);
      if (!dependents.has(k)) dependents.set(k, []);
      dependents.get(k).push(t);
    }
  }
  const states = new Map(tasks.filter((t) => t.n != null).map((t) => [key(t.n), stateOf(t, byN)]));
  idx = { byN, dependents, states };
  indexCache.set(issue, idx);
  return idx;
}

function stateOf(t, byN) {
  const blockers = t.blockedBy.map((b) =>
    byN.get(key(b)) || { n: Number(b), title: "missing task", status: "unknown", missing: true });
  const open = blockers.filter((b) => b.status !== "done");
  let kind;
  if (t.status === "done") kind = "done";
  else if (t.status === "in-progress") kind = "active";
  else if (t.status === "dropped") kind = "dropped";
  else if (t.status === "unknown") kind = "unknown";
  else kind = open.length ? "waiting" : "ready";
  return { kind, blockers, open };
}

function shortState(st) {
  if (st.kind === "waiting") return `Waiting on ${st.open.map((b) => num(b.n)).join(", ")}`;
  return KIND_LABEL[st.kind];
}

function tally(issue) {
  const { states } = issueIndex(issue);
  const c = { done: 0, active: 0, ready: 0, waiting: 0, dropped: 0, unknown: 0 };
  for (const st of states.values()) c[st.kind]++;
  return c;
}

function tallyText(issue) {
  const c = tally(issue);
  const total = (issue.tasks || []).length;
  const parts = [`${c.done} of ${total} done`];
  if (c.active) parts.push(`${c.active} in progress`);
  if (c.ready) parts.push(`${c.ready} ready`);
  if (c.waiting) parts.push(`${c.waiting} waiting`);
  if (c.dropped) parts.push(`${c.dropped} dropped`);
  if (c.unknown) parts.push(`${c.unknown} unknown`);
  return parts.join(" · ");
}

export { num, key, KIND_LABEL, issueIndex, shortState, tally, tallyText };
