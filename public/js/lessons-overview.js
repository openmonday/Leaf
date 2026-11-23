/* Topic progress for the Lessons landing page. */

import { el } from "./dom.js";
import { learnerProfileHash, lessonTopicHash } from "./lessons.js";

function topicRow(topic) {
  const href = lessonTopicHash(topic);
  const planned = topic.lessons.length > 0;
  const { done, skipped, total } = topic.progress;
  const remaining = total - done - skipped;
  const ready = topic.lessons.filter((lesson) => lesson.state === "ready").slice(0, 3);
  return el("li", { class: "lesson-summary" }, [
    el("div", { class: "lesson-summary-title" }, [
      el("h2", {}, [el("a", { href }, [topic.title])]),
      topic.goal ? el("p", { class: "lesson-summary-goal" }, [topic.goal]) : null,
    ]),
    el("div", { class: "lesson-summary-progress" }, planned ? [
      el("p", { class: "lesson-summary-count" }, [`${done} / ${total} done`]),
      el("div", {
        class: "lesson-summary-track", role: "progressbar", "aria-label": `${topic.title} completion`,
        "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(done),
      }, [el("span", { style: `width:${(done / total) * 100}%` })]),
      el("p", { class: "lesson-summary-meta" }, [
        `${remaining} remaining${skipped ? ` · ${skipped} skipped` : ""}`,
      ]),
    ] : [el("p", { class: "lesson-summary-count" }, [`${total} ${total === 1 ? "lesson" : "lessons"}`])]),
    ready.length ? el("div", { class: "lesson-summary-ready" }, [
      el("span", { class: "eyebrow" }, ["Ready next"]),
      el("ul", {}, ready.map((lesson) => el("li", {}, [el("a", { href }, [lesson.title])]))),
    ]) : null,
  ]);
}

function renderLessonsOverview(tree) {
  return [
    el("p", { class: "eyebrow eyebrow-doc" }, ["Lessons"]),
    el("h1", {}, ["Overview"]),
    tree.learner ? el("p", { class: "lesson-summary-profile" }, [
      el("a", { href: learnerProfileHash() }, ["Learner profile"]),
    ]) : null,
    tree.topics.length
      ? el("ul", { class: "lesson-summaries", "aria-label": "Topics" }, tree.topics.map(topicRow))
      : el("p", { class: "empty" }, ["No topics yet. Add a topic folder under .lessons to get started."]),
  ].filter(Boolean);
}

export { renderLessonsOverview };
