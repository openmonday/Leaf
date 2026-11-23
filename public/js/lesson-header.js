/* Lesson articles use the Markdown heading; roadmap context belongs here. */

import { el } from "./dom.js";
import { lessonTopicHash } from "./lessons.js";

function renderLessonHeader(entry, heading) {
  return [
    el("nav", { class: "crumbs", "aria-label": "Lesson location" }, [
      el("a", { class: "crumb-back", href: lessonTopicHash(entry.topic) }, [
        el("span", { "aria-hidden": "true" }, ["← "]), entry.topic.title,
      ]),
    ]),
    heading || el("h1", {}, [entry.title]),
  ];
}

export { renderLessonHeader };
