/* Native links for Lessons pages and actual articles. */

import { el, glyph } from "./dom.js";
import { LESSON_STATE_LABEL, lessonCompletionId } from "./lessons-progress.js";
import {
  lessonArticleHash, lessonDocumentHash, learnerProfileHash, lessonTopicHash, lessonsOverviewHash,
} from "./lessons.js";

function railLink(label, href, current, indicator = null, state = null) {
  return el("li", {}, [el("a", {
    class: "row", href, "aria-current": href === current ? "true" : null,
    "aria-label": state ? `${label} — ${LESSON_STATE_LABEL[state]}` : null,
  }, [indicator, el("span", { class: "row-label" }, [label])])]);
}

function lessonDot(lesson, finished) {
  if (!lesson.state) return null;
  const dot = el("span", {
    class: `dot${finished ? " just-done" : ""}`, "data-kind": lesson.state,
  }, [glyph(lesson.state, 12)]);
  return el("span", { class: "row-lead", title: LESSON_STATE_LABEL[lesson.state] }, [dot]);
}

function unlinkedLesson(lesson, indicator) {
  return el("li", {}, [el("span", { class: "row lesson-unwritten" }, [
    indicator,
    el("span", { class: "row-label" }, [lesson.title]),
    el("span", { class: "row-sub" }, ["No article"]),
  ])]);
}

function renderLessonsRail(tree, current, justDone) {
  const listed = new Set([tree.learner?.path]);
  const rows = [railLink("Overview", lessonsOverviewHash(), current)];
  if (tree.learner) rows.push(railLink("Learner profile", learnerProfileHash(), current));
  for (const topic of tree.topics) {
    const topicRow = railLink(topic.title, lessonTopicHash(topic), current);
    const articles = (lessons) => lessons.map((lesson) => {
      const dot = lessonDot(lesson, justDone.has(lessonCompletionId(topic, lesson.slug)));
      if (!lesson.path) return unlinkedLesson(lesson, dot);
      listed.add(lesson.path);
      return railLink(lesson.title, lessonArticleHash(topic, lesson), current, dot, lesson.state);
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
