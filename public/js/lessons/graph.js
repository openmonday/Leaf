/* Adapt a Lessons roadmap to the shared dependency graph. */

import { LESSON_STATE_LABEL, lessonCompletionId } from "./progress.js";

function roadmapForEntry(entry) {
  const topic = entry?.topic;
  if (!topic?.lessons.length) return null;
  if (entry.kind === "lesson-topic" || (entry.kind === "lesson" && topic.lessons.some((lesson) => lesson.path === entry.path))) {
    return topic;
  }
  return null;
}

function roadmapNodes(topic) {
  const satisfied = new Set(topic.lessons.filter(({ status }) => status === "done" || status === "skipped").map(({ slug }) => slug));
  const nodes = topic.lessons.map(({ slug, title, requires }, order) => ({
    id: slug,
    order,
    title,
    dependencies: requires.map((id) => ({ id, satisfied: satisfied.has(id) })),
  }));
  const presentation = new Map(topic.lessons.map(({ slug, title, state, status, objective, path }) => {
    const label = LESSON_STATE_LABEL[state];
    return [slug, {
      title, kind: state, status, path, objective, label,
      completionId: lessonCompletionId(topic, slug),
      spoken: `${title} — ${label}. ${objective} ${path ? "Open lesson article." : "Show objective (no article)."}`,
    }];
  }));
  return { nodes, presentation, topic };
}

export { roadmapForEntry, roadmapNodes };
