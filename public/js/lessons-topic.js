/* Topic content before the roadmap graph renderer takes over. */

import { el } from "./dom.js";
import { lessonArticleHash } from "./lessons.js";

function renderLessonTopic(topic) {
  const roadmap = topic.lessons;
  return [
    el("p", { class: "eyebrow eyebrow-doc" }, ["Topic"]),
    el("h1", {}, [topic.title]),
    el("div", { class: "prose" }, roadmap.length ? [
      el("p", {}, [topic.goal]),
      el("ol", {}, roadmap.map((lesson) => el("li", {}, [
        lesson.path ? el("a", { href: lessonArticleHash(topic, lesson) }, [lesson.title]) : lesson.title,
        lesson.objective ? el("p", {}, [lesson.objective]) : null,
      ]))),
    ] : [el("p", { class: "empty" }, ["This topic has no canonical lesson articles yet. Other Markdown files are listed in the rail."])]),
  ];
}

export { renderLessonTopic };
