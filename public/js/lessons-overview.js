/* Lessons landing page. Progress presentation is separate from routing. */

import { el } from "./dom.js";
import { learnerProfileHash, lessonTopicHash } from "./lessons.js";

function renderLessonsOverview(tree) {
  return [
    el("p", { class: "eyebrow eyebrow-doc" }, ["Lessons"]),
    el("h1", {}, ["Overview"]),
    el("div", { class: "prose" }, [
      tree.learner ? el("p", {}, [el("a", { href: learnerProfileHash() }, ["Learner profile"])]) : null,
      tree.topics.length
        ? el("ul", {}, tree.topics.map((topic) => el("li", {}, [
          el("a", { href: lessonTopicHash(topic) }, [topic.title]),
        ])))
        : el("p", { class: "empty" }, ["No topics yet. Add a topic folder under .lessons to get started."]),
    ]),
  ];
}

export { renderLessonsOverview };
