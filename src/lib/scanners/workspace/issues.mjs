/* Scan issue specs and their companion documents, then check cross-issue blockers. */
import path from "node:path";
import { headings, proseOnly, titleCase } from "../../documents/markdown.mjs";
import { listSubdirs, readDoc, resolveDoc } from "./filesystem.mjs";

const SPEC_SECTIONS = [
  "Problem Statement", "Solution", "Scenarios", "Implementation Decisions",
  "Constraints", "Out of Scope", "Verification",
];
const STATUSES = new Set(["pending", "in-progress", "done", "dropped"]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseSpec(md, warn, error) {
  const outline = headings(md);
  const title = outline[0]?.level === 1 ? outline[0].text : null;
  if (!title) warn("spec must start with a # Title heading");
  const sections = new Set(outline.filter(({ level }) => level === 2).map(({ text }) => text.toLowerCase()));
  for (const name of SPEC_SECTIONS) {
    if (!sections.has(name.toLowerCase())) warn(`spec is missing "## ${name}"`);
  }

  // Do not treat examples or prose in the spec body as issue metadata.
  const [header] = proseOnly(md).split(/^#{2,6}[ \t]+/m, 1);
  const statuses = [...header.matchAll(/^Status:[ \t]*(.*)$/gm)];
  const statusRaw = statuses[0]?.[1].trim() || null;
  const status = statuses.length === 1 && STATUSES.has(statusRaw) ? statusRaw : "unknown";
  if (status === "unknown") error("spec needs one Status line: pending, in-progress, done, or dropped");

  const blockers = [...header.matchAll(/^Blocked by:[ \t]*(.*)$/gm)];
  const raw = blockers[0]?.[1].trim();
  const slugs = raw === "None" ? [] : (raw || "").split(",").map((slug) => slug.trim());
  const blockersValid = blockers.length === 1 && slugs.every((slug) => SLUG.test(slug));
  if (!blockersValid) error("spec needs one Blocked by line: None or a comma-separated list of issue slugs");

  return {
    title, specHeadings: outline.map(({ text }) => text),
    status, statusRaw, blockedBy: blockersValid ? [...new Set(slugs)] : [], blockersValid,
  };
}

async function scanIssue(root, layout, slug, diagnostics) {
  const { issuesDirectory, issueFiles, referenceDirectory } = layout;
  const rel = `${issuesDirectory}/${slug}`;
  const specPath = `${rel}/${issueFiles.spec}`;
  const modulesPath = `${rel}/${issueFiles.modules}`;
  const researchPath = `${rel}/${issueFiles.research}`;
  const [spec, modules, research] = await Promise.all([
    readDoc(root, specPath, referenceDirectory).catch(() => null),
    resolveDoc(root, modulesPath, referenceDirectory),
    resolveDoc(root, researchPath, referenceDirectory),
  ]);
  const push = (severity, path, message) => diagnostics.push({ severity, path, message });
  if (!spec) push("warn", rel, `issue has no readable ${issueFiles.spec}; run /to-issues to create it`);
  if (!modules) push("warn", rel, `issue has no readable ${issueFiles.modules}; run /to-issues to create it`);
  const parsed = spec ? parseSpec(spec.md,
    (message) => push("warn", specPath, message),
    (message) => push("error", specPath, message)) : {
    specHeadings: [], status: "unknown", statusRaw: null, blockedBy: [], blockersValid: false,
  };
  return {
    ...parsed, slug, path: rel, title: parsed.title || titleCase(slug),
    specPath: spec ? specPath : null,
    modulesPath: modules ? modulesPath : null,
    researchPath: research ? researchPath : null,
  };
}

function checkBlockers(issues, diagnostics) {
  const bySlug = new Map(issues.filter(({ specPath }) => specPath).map((issue) => [issue.slug, issue]));
  const active = new Set();
  const visited = new Set();
  const error = (issue, message) => diagnostics.push({ severity: "error", path: issue.specPath, message });
  function walk(issue) {
    if (visited.has(issue.slug)) return;
    active.add(issue.slug);
    for (const slug of issue.blockedBy) {
      const blocker = bySlug.get(slug);
      if (!blocker) {
        error(issue, `blocked by "${slug}", which has no readable issue spec`);
      } else if (active.has(slug)) {
        const trail = [...active];
        error(issue, `dependency cycle: ${[...trail.slice(trail.indexOf(slug)), slug].join(" → ")}`);
      } else {
        walk(blocker);
      }
    }
    active.delete(issue.slug);
    visited.add(issue.slug);
  }
  for (const issue of bySlug.values()) walk(issue);
}

export async function scanIssues(root, layout, diagnostics) {
  const issues = [];
  for (const slug of await listSubdirs(path.join(root, layout.issuesDirectory))) {
    issues.push(await scanIssue(root, layout, slug, diagnostics));
  }
  checkBlockers(issues, diagnostics);
  return issues;
}
