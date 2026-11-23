/* Native links for Lessons pages and actual articles. */

import { el } from "./dom.js";
import {
  lessonArticleHash, lessonDocumentHash, learnerProfileHash, lessonTopicHash, lessonsOverviewHash,
} from "./lessons.js";

function railLink(label, href, current) {
  return el("li", {}, [el("a", {
    class: "row", href, "aria-current": href === current ? "true" : null,
  }, [el("span", { class: "row-label" }, [label])])]);
}

function unlinkedLesson(lesson) {
  return el("li", {}, [el("span", { class: "row lesson-unwritten" }, [
    el("span", { class: "row-label" }, [lesson.title]),
    el("span", { class: "row-sub" }, ["No article"]),
  ])]);
}

function renderLessonsRail(tree, current) {
  const listed = new Set([tree.learner?.path]);
  const rows = [railLink("Overview", lessonsOverviewHash(), current)];
  if (tree.learner) rows.push(railLink("Learner profile", learnerProfileHash(), current));
  for (const topic of tree.topics) {
    const topicRow = railLink(topic.title, lessonTopicHash(topic), current);
    const articles = (lessons) => lessons.map((lesson) => {
      if (!lesson.path) return unlinkedLesson(lesson);
      listed.add(lesson.path);
      return railLink(lesson.title, lessonArticleHash(topic, lesson), current);
    });
    if (topic.lessons.length) {
      topicRow.append(el("ul", { class: "tree lesson-rail-children" }, articles(topic.lessons)));
    }
    if (topic.others.length) {
      const others = el("ul", { class: "tree lesson-rail-children" }, articles(topic.others));
      if (topic.lessons.length) topicRow.append(el("p", { class: "eyebrow lesson-rail-label" }, ["Other lessons"]));
      topicRow.append(others);
    }
    rows.push(topicRow);
  }
  const loose = tree.files.filter((file) => !listed.has(file.path));
  return el("nav", { class: "rail-block lessons-rail", "aria-label": "Lessons" }, [
    el("ul", { class: "tree" }, rows),
    loose.length ? el("p", { class: "eyebrow lesson-rail-label" }, ["Files"]) : null,
    loose.length ? el("ul", { class: "tree" }, loose.map((file) =>
      railLink(file.title, lessonDocumentHash(file.path), current))) : null,
  ]);
}

export { renderLessonsRail };
