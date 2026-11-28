/* Adapt the workspace's issues to the shared dependency graph. */

import { issueCompletionId, issueState } from "./issues.js";
import { cmd, el } from "../dom.js";

export function issueGraph(issues) {
  const bySlug = new Map(issues.map((issue) => [issue.slug, issue]));
  return {
    nodes: issues.map(({ slug, title, blockedBy }, order) => ({
      id: slug,
      order,
      title,
      dependencies: blockedBy.map((id) => ({ id, satisfied: bySlug.get(id)?.status === "done" })),
    })),
    presentation: new Map(issues.map((issue) => {
      const { kind, label, detail } = issueState(issue, bySlug);
      const { slug, title, status, specPath, blockedBy } = issue;
      return [slug, {
        kind, status, label, path: specPath, completionId: issueCompletionId(slug),
        listLabel: specPath ? detail : `${detail} · No spec`,
        spoken: [
          `${title}. ${detail}.`,
          blockedBy.length && kind !== "waiting" ? `Blocked by ${blockedBy.join(", ")}.` : "",
          specPath ? "Open issue spec." : "No spec available.",
        ].filter(Boolean).join(" "),
      }];
    })),
    empty: () => el("p", {}, ["No issues yet. Run ", cmd("/to-issues"), " to add an issue."]),
    cycle: (edges) => `Dependency edges not drawn because of a cycle: ${edges.map(({ from, to }) => `${from} → ${to}`).join(", ")}. See Workspace check.`,
  };
}
