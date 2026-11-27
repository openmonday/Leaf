/* Lessons tree entries and shareable routes. No DOM or shared state. */

import { encodeDocPath } from "../routing/doc-path.js";

const LESSONS_TAB = "lessons";
const LEARNER_TAB = "learner";

const lessonsOverviewHash = () => "#/lessons";
const learnerProfileHash = () => "#/lessons/learner.md";
const lessonTopicHash = (topic) => `${lessonsOverviewHash()}/${encodeURIComponent(topic.slug)}`;
const lessonArticleHash = (topic, lesson) => `${lessonTopicHash(topic)}/${encodeURIComponent(lesson.slug)}`;
const lessonDocumentHash = (path) => `#/docs/${encodeDocPath(path)}`;

function lessonsOverviewEntry() {
  return { kind: "lessons-overview", tab: LESSONS_TAB, title: "Overview" };
}

function learnerEntry(tree) {
  if (!tree.learner) return null;
  return { ...tree.learner, kind: "learner-profile", tab: LEARNER_TAB };
}

function lessonArticleEntry(topic, lesson) {
  if (!lesson?.path) return null;
  return { kind: "lesson", tab: LESSONS_TAB, path: lesson.path, title: lesson.title, topic, lesson };
}

function lessonTopicEntry(topic) {
  if (!topic.lessons.length && topic.others.length) {
    // The tree supplies canonical articles in slug order. Keep the topic URL,
    // even though the presentation uses an actual document in this case.
    return { ...lessonArticleEntry(topic, topic.others[0]), route: lessonTopicHash(topic) };
  }
  return { kind: "lesson-topic", tab: LESSONS_TAB, title: topic.title, topic };
}

function lessonsEntryForPath(tree, path) {
  if (!path) return null;
  if (tree.learner?.path === path) return learnerEntry(tree);
  const topic = tree.topics.find((item) => item.slug === path.split("/", 1)[0]);
  const lesson = topic && (topic.lessons.find((item) => item.path === path)
    || topic.others.find((item) => item.path === path));
  if (lesson) return lessonArticleEntry(topic, lesson);
  const file = tree.files.find((item) => item.path === path);
  return file ? { ...file, kind: "doc", tab: LESSONS_TAB, section: { title: "Lessons" } } : null;
}

function isLessonsPage(entry) {
  return entry?.kind === "lessons-overview" || entry?.kind === "lesson-topic";
}

function lessonsHashForEntry(entry) {
  if (!entry) return null;
  if (entry.route) return entry.route;
  if (entry.kind === "lessons-overview") return lessonsOverviewHash();
  if (entry.kind === "lesson-topic") return lessonTopicHash(entry.topic);
  if (entry.kind === "lesson") return lessonArticleHash(entry.topic, entry.lesson);
  if (entry.kind === "learner-profile") return learnerProfileHash();
  return lessonDocumentHash(entry.path);
}

function readLessonsHash(tree, hash) {
  const raw = hash.replace(/^#\/?/, "");
  let entry;
  try {
    const [root, ...parts] = raw.split("/").map(decodeURIComponent);
    if (root === "docs" && parts.length) {
      entry = lessonsEntryForPath(tree, parts.join("/"));
    } else if (root === "lessons") {
      if (parts.length === 1 && parts[0] === "learner.md") entry = learnerEntry(tree);
      else if (parts.length === 1 || parts.length === 2) {
        const topic = tree.topics.find((item) => item.slug === parts[0]);
        if (topic && parts.length === 1) entry = lessonTopicEntry(topic);
        if (topic && parts.length === 2) {
          const lesson = topic.lessons.find((item) => item.slug === parts[1])
            || topic.others.find((item) => item.slug === parts[1]);
          entry = lessonArticleEntry(topic, lesson);
        }
      }
    }
  } catch (err) {
    if (!(err instanceof URIError)) throw err;
  }
  entry ||= lessonsOverviewEntry();
  return { tab: entry.tab, entry };
}

function lessonsTabs(tree) {
  const defs = [{ key: LESSONS_TAB, label: "Overview" }];
  if (tree.learner) defs.push({ key: LEARNER_TAB, label: "Learner profile" });
  return defs;
}

function lessonsEntryForTab(tree, tab) {
  return (tab === LEARNER_TAB && learnerEntry(tree)) || lessonsOverviewEntry();
}

export {
  lessonsOverviewHash, learnerProfileHash, lessonTopicHash, lessonArticleHash, lessonDocumentHash,
  lessonsOverviewEntry, lessonTopicEntry, lessonArticleEntry, lessonsEntryForPath, isLessonsPage,
  lessonsHashForEntry, readLessonsHash, lessonsTabs, lessonsEntryForTab,
};
