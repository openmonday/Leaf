/* Validate the roadmap skill's producer contract; only structural findings
 * invalidate the plan. The filesystem scanner supplies readable articles. */
export function isSlug(value) {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

const STATUSES = new Set(["planned", "done", "skipped"]);
const ROADMAP_FIELDS = new Set(["title", "goal", "lessons"]);
const LESSON_FIELDS = new Set(["slug", "title", "objective", "requires", "status"]);

const object = (value) => value && typeof value === "object" && !Array.isArray(value);
const text = (value) => typeof value === "string" && value.trim() !== "";

export function parseRoadmap(json, articles, path, diagnostics) {
  let invalid = false;
  const error = (message) => {
    invalid = true;
    diagnostics.push({ severity: "error", path, message });
  };
  const warn = (message) => diagnostics.push({ severity: "warn", path, message });
  function warnExtra(data, fields, context = "") {
    for (const key of Object.keys(data)) {
      if (!fields.has(key)) warn(`${context}unknown field ${JSON.stringify(key)}`);
    }
  }

  let data;
  try {
    data = JSON.parse(json);
  } catch {
    error("invalid roadmap JSON");
    return null;
  }
  if (!object(data)) {
    error("roadmap must be a JSON object");
    return null;
  }
  warnExtra(data, ROADMAP_FIELDS);
  const { title, goal, lessons } = data;
  if (!text(title)) error("title must be a non-empty string");
  if (!text(goal)) error("goal must be a non-empty string");
  if (!Array.isArray(lessons) || lessons.length === 0) {
    error("lessons must be a non-empty array");
    return null;
  }

  const seen = new Map();
  lessons.forEach((lesson, i) => {
    const at = `lessons[${i}]`;
    if (!object(lesson)) {
      error(`${at} must be an object`);
      return;
    }
    const { slug, title, objective, requires, status: rawStatus } = lesson;
    const name = text(slug) ? `${at} (${slug})` : at;
    warnExtra(lesson, LESSON_FIELDS, `${name}: `);
    const validSlug = isSlug(slug);
    if (!validSlug) error(`${name}: slug must be kebab-case`);
    else if (seen.has(slug)) error(`${name}: duplicate slug`);
    if (!text(title)) error(`${name}: title must be a non-empty string`);
    if (!text(objective)) error(`${name}: objective must be a non-empty string`);

    const status = STATUSES.has(rawStatus) ? rawStatus : "unknown";
    if (status === "unknown") warn(`${name}: status must be planned, done, or skipped`);
    if (!Array.isArray(requires)) {
      error(`${name}: requires must be an array of slugs`);
    } else {
      for (const req of requires) {
        if (!isSlug(req)) error(`${name}: requires must name kebab-case slugs`);
        else if (req === slug) error(`${name}: requires itself`);
        else if (!seen.has(req)) error(`${name}: requires "${req}", which is not an earlier lesson`);
      }
    }

    if (!validSlug) return;
    const article = articles.get(slug);
    if (status === "done" && !article) warn(`${name}: done, but ${slug}/${slug}.md is missing or unreadable`);
    const prerequisites = Array.isArray(requires) ? [...new Set(requires)] : [];
    const ready = prerequisites.every((req) => {
      const previous = seen.get(req)?.status;
      return previous === "done" || previous === "skipped";
    });
    seen.set(slug, {
      slug, title, objective, requires: prerequisites, status,
      state: status === "planned" ? (ready ? "ready" : "waiting") : status,
      path: article?.path ?? null,
    });
  });

  return invalid ? null : { title, goal, lessons: [...seen.values()] };
}
