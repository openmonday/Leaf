/* A lesson's article header and optional roadmap status strip. */

import { el, glyph } from "./dom.js";
import { lessonArticleHash, lessonTopicHash } from "./lessons.js";

const STATE = {
  done: "Done", skipped: "Skipped", ready: "Ready", waiting: "Waiting", unknown: "Unknown status",
};

function step(topic, lesson, direction) {
  if (!lesson) return null;
  const text = direction === "Previous" ? "‹ Previous" : "Next ›";
  return el("a", {
    href: lessonArticleHash(topic, lesson),
    "aria-label": `${direction} lesson: ${lesson.title}`,
    title: lesson.title,
  }, [text]);
}

function prerequisite(topic, lesson) {
  return lesson.path
    ? el("a", { class: "tlink", href: lessonArticleHash(topic, lesson) }, [lesson.title])
    : el("span", {}, [lesson.title]);
}

function renderLessonHeader(entry, heading) {
  const { topic, lesson } = entry;
  const roadmap = topic.lessons;
  const index = roadmap.findIndex(({ slug }) => slug === lesson.slug);
  const planned = index !== -1;
  const prev = planned ? roadmap.slice(0, index).reverse().find((entry) => entry.path) : null;
  const next = planned ? roadmap.slice(index + 1).find((entry) => entry.path) : null;
  const crumbs = el("nav", { class: "crumbs", "aria-label": "Lesson location" }, [
    el("a", { class: "crumb-back", href: lessonTopicHash(topic) }, [
      el("span", { "aria-hidden": "true" }, ["← "]), topic.title,
    ]),
    planned ? el("span", { class: "crumb-here" }, [`Lesson ${index + 1} of ${roadmap.length}`]) : null,
    prev || next ? el("span", { class: "crumb-step" }, [step(topic, prev, "Previous"), step(topic, next, "Next")]) : null,
  ]);
  const title = heading || el("h1", {}, [entry.title]);
  if (!planned) return [crumbs, title];

  const requirements = lesson.requires.map((slug) => roadmap.find((item) => item.slug === slug)).filter(Boolean);
  const strip = el("section", { class: "status", "data-kind": lesson.state, "aria-label": "Lesson status" }, [
    el("div", { class: "status-main" }, [
      el("p", { class: "status-line" }, [
        el("span", { class: "status-glyph" }, [glyph(lesson.state, 18)]),
        el("strong", { class: "status-word" }, [STATE[lesson.state]]),
        el("span", { class: "status-raw", title: "As written in roadmap.json" }, [`Status: ${lesson.status}`]),
      ]),
      el("p", { class: "status-say lesson-objective" }, [lesson.objective]),
      requirements.length ? el("dl", { class: "rels" }, [
        el("div", { class: "rel" }, [
          el("dt", {}, ["Requires"]),
          el("dd", {}, requirements.flatMap((item, i) => i
            ? [el("span", { class: "sep", "aria-hidden": "true" }, ["·"]), prerequisite(topic, item)]
            : [prerequisite(topic, item)])),
        ]),
      ]) : null,
    ]),
  ]);
  return [crumbs, title, strip];
}

export { renderLessonHeader };
