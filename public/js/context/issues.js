/* Context issue documents, derived states, and completion transitions. */

const ISSUE_DOCUMENTS = {
  spec: { field: "specPath", label: "Spec" },
  modules: { field: "modulesPath", label: "Modules" },
  research: { field: "researchPath", label: "Research" },
};

const STATE_LABEL = {
  done: "Done",
  active: "In progress",
  ready: "Ready",
  waiting: "Waiting",
  dropped: "Dropped",
  unknown: "Unknown status",
};

const issueCompletionId = (slug) => `issue:${slug}`;

function issueState(issue, bySlug) {
  const open = issue.blockedBy.filter((slug) => bySlug.get(slug)?.status !== "done");
  let kind;
  switch (issue.status) {
    case "done": kind = "done"; break;
    case "in-progress": kind = "active"; break;
    case "dropped": kind = "dropped"; break;
    case "pending": kind = issue.blockersValid === false ? "unknown" : open.length ? "waiting" : "ready"; break;
    default: kind = "unknown";
  }
  const label = kind === "unknown" && issue.status === "pending" ? "Unknown blockers" : STATE_LABEL[kind];
  return { kind, label, detail: kind === "waiting" ? `Waiting on ${open.join(", ")}` : label };
}

function finishedIssues(before, after) {
  const previous = new Map((before?.issues || []).map(({ slug, status }) => [slug, status]));
  return (after?.issues || []).filter(({ slug, status }) =>
    status === "done" && previous.has(slug) && previous.get(slug) !== "done");
}

export { ISSUE_DOCUMENTS, issueCompletionId, issueState, finishedIssues };
