/* Topic landing when there is no roadmap or canonical article to show. */

import { el } from "../dom.js";

export function renderLessonTopic(topic) {
  return [
    el("p", { class: "eyebrow eyebrow-doc" }, ["Topic"]),
    el("h1", {}, [topic.title]),
    el("div", { class: "prose" }, [
      el("p", { class: "empty" }, ["This topic has no canonical lesson articles yet. Other Markdown files are listed in the rail."]),
    ]),
  ];
}
