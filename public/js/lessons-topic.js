/* Topic fallback and the Lessons adapter for the shared dependency graph. */

import { el } from "./dom.js";

function renderLessonTopic(topic) {
  return [
    el("p", { class: "eyebrow eyebrow-doc" }, ["Topic"]),
    el("h1", {}, [topic.title]),
    el("div", { class: "prose" }, [
      el("p", { class: "empty" }, ["This topic has no canonical lesson articles yet. Other Markdown files are listed in the rail."]),
    ]),
  ];
}

function roadmapForEntry(entry) {
  const topic = entry?.topic;
  if (!topic?.lessons.length) return null;
  if (entry.kind === "lesson-topic" || (entry.kind === "lesson" && topic.lessons.some((lesson) => lesson.path === entry.path))) {
    return topic;
  }
  return null;
}

const LABELS = { done: "Done", ready: "Ready", waiting: "Waiting", skipped: "Skipped", unknown: "Unknown" };

function roadmapNodes(topic) {
  const satisfied = new Set(topic.lessons.filter(({ status }) => status === "done" || status === "skipped").map(({ slug }) => slug));
  const nodes = topic.lessons.map(({ slug, title, requires }, order) => ({
    id: slug,
    order,
    title,
    dependencies: requires.map((id) => ({ id, satisfied: satisfied.has(id) })),
  }));
  const presentation = new Map(topic.lessons.map(({ slug, title, state, status, objective, path }) => {
    const label = LABELS[state];
    return [slug, {
      title, kind: state, status, path, objective, label,
      completionId: `lesson:${topic.slug}/${slug}`,
      spoken: `${title} — ${label}. ${objective} ${path ? "Open lesson article." : "Show objective (no article)."}`,
    }];
  }));
  return { nodes, presentation, topic };
}

export { renderLessonTopic, roadmapForEntry, roadmapNodes };
