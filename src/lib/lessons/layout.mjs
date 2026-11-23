export const LESSONS_DIR = ".lessons";
export const ROADMAP_NAME = "roadmap.json";
export const LEARNER_PATH = "learner.md";

export function isSlug(value) {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function articlePath(topic, slug) {
  return `${topic}/${slug}/${slug}.md`;
}

export function articleSlug(rel) {
  const [topic, slug] = rel.split("/");
  return isSlug(topic) && isSlug(slug) && rel === articlePath(topic, slug) ? slug : null;
}
