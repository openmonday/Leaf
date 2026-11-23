/* Stable roadmap presentation state, independent of whether a file exists. */

const LESSON_STATE_LABEL = {
  done: "Done", ready: "Ready", waiting: "Waiting", skipped: "Skipped", unknown: "Unknown status",
};

const lessonCompletionId = (topic, slug) => `lesson:${topic.slug}/${slug}`;

function finishedLessons(before, after) {
  if (before?.mode !== "lessons" || after?.mode !== "lessons") return [];
  const beforeTopics = new Map(before.topics.map((topic) => [topic.slug, topic.lessons]));
  const finished = [];
  for (const topic of after.topics) {
    const previous = new Map((beforeTopics.get(topic.slug) || []).map(({ slug, status }) => [slug, status]));
    for (const { slug, status, title } of topic.lessons) {
      const oldStatus = previous.get(slug);
      if (status === "done" && (oldStatus === "planned" || oldStatus === "skipped")) {
        finished.push({ id: lessonCompletionId(topic, slug), title });
      }
    }
  }
  return finished;
}

export { LESSON_STATE_LABEL, lessonCompletionId, finishedLessons };
