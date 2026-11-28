/* The article: empty states, document headers, and Markdown body. */

import { S, lessonsMode } from "../state.js";
import { ISSUE_DOCUMENTS } from "../context/issues.js";
import { cmd, el } from "../dom.js";
import { article } from "../refs.js";
import { mdToNodes } from "./markdown.js";
import { issueDocumentEntry } from "../routing/entries.js";
import { hashForEntry } from "../routing/hash.js";
import { isLessonsPage } from "../lessons/routes.js";
import { renderLessonsOverview } from "../lessons/overview.js";
import { renderLessonTopic } from "../lessons/topic.js";
import { renderLessonHeader } from "../lessons/header.js";

function emptyArticle() {
  const page = (title, ...kids) => [el("h1", {}, [title]), el("p", { class: "empty" }, kids)];
  if (!S.tree || S.tree.ok === false) {
    return page("Content unavailable", "Leaf couldn't read the selected folder. Check the server output and try again.");
  }
  if (S.tree?.mode === "docs") {
    if (!(S.tree.sections || []).length) {
      return page("No Markdown documents found", "Put .md files in this folder, or point leaf at another folder with ", cmd("leaf <dir>"), ".");
    }
    return page("Nothing to read here", "This section has no Markdown documents.");
  }
  if (S.tab === "overview") {
    return page("No Markdown files yet", "Put Markdown files in ", cmd(".context/"), " or run ", cmd("/setup-context"), " to set up the workspace.");
  }
  if (S.tab === "glossary") {
    return page("No glossary yet", "Run ", cmd("/setup-context"), " to create ", cmd("GLOSSARY.md"), " with the project's domain terms.");
  }
  if (S.tab === "map") {
    return page("No module files yet", "Run ", cmd("/draw-map"), " to describe the committed code under ", cmd("map/"), ".");
  }
  return page("Nothing to read here", "Choose an issue document from the navigation.");
}

function issueHeader(doc, heading) {
  const { issue, kind, path } = doc;
  const links = Object.entries(ISSUE_DOCUMENTS).flatMap(([other, { label }]) => {
    if (other === kind) return [];
    const entry = issueDocumentEntry(issue, other);
    return entry ? [el("a", { class: "doc-jump", href: hashForEntry(entry) }, [label])] : [];
  });
  const crumbs = el("nav", { class: "crumbs", "aria-label": "Issue location" }, [
    el("a", { class: "crumb-back", href: "#/issues" }, [el("span", { "aria-hidden": "true" }, ["← "]), "Issues"]),
    el("span", { class: "crumb-here", title: path }, [kind === "spec" ? "Spec" : `${issue.title} · ${doc.title}`]),
  ]);
  const title = kind === "spec" ? el("h1", {}, [issue.title]) : heading || el("h1", {}, [doc.title]);
  return [crumbs, title, ...(links.length ? [el("p", { class: "doc-jumps" }, links)] : [])];
}

function moduleFileMeta(moduleFile) {
  const rows = [
    el("div", { class: "fact" }, [
      el("dt", {}, ["Type"]),
      el("dd", {}, [moduleFile.type || "missing"]),
    ]),
    el("div", { class: "fact" }, [
      el("dt", {}, ["Since"]),
      el("dd", {}, [el("code", {}, [moduleFile.since || "missing"])]),
    ]),
  ];
  const files = moduleFile.files?.length
    ? el("ul", { class: "module-file-sources" }, moduleFile.files.map((file) => el("li", {}, [el("code", {}, [file])])))
    : el("p", { class: "empty" }, ["No files listed in the module file front matter."]);
  return el("section", { class: "module-file-facts", "aria-label": "Module file details" }, [
    el("dl", { class: "facts" }, rows),
    el("p", { class: "fact-label" }, ["Files this module file covers"]),
    files,
  ]);
}

function moduleFileHeader(doc) {
  return [
    el("p", { class: "eyebrow eyebrow-doc", title: doc.path }, ["Module file"]),
    el("h1", {}, [doc.title]),
    moduleFileMeta(doc.moduleFile),
  ];
}

function docEyebrow() {
  if (S.doc.kind === "doc") {
    return el("p", { class: "eyebrow eyebrow-doc", title: S.doc.path }, [S.doc.section?.title || "Document"]);
  }
  if (S.doc.kind === "learner-profile") return el("p", { class: "eyebrow eyebrow-doc", title: S.doc.path }, ["Learner profile"]);
  if (S.doc.kind === "glossary") return el("p", { class: "eyebrow eyebrow-doc", title: S.doc.path }, ["Glossary"]);
  return null;
}

function articleMarkdown() {
  let md = S.doc?.md || "";
  if (lessonsMode() || S.doc?.kind === "module-file" || S.doc?.kind === "doc") {
    md = md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  }
  return md;
}

let articleSeq = 0;

async function renderArticle() {
  const seq = ++articleSeq;
  S.mdError = null;
  article.dataset.kind = S.doc?.kind || "empty";

  if (S.doc?.kind === "issues-overview") {
    article.replaceChildren();
    return true;
  }

  if (!S.tree || S.tree.ok === false || !S.doc) {
    article.textContent = "";
    article.append(...emptyArticle());
    return true;
  }

  if (isLessonsPage(S.doc)) {
    const page = S.doc.kind === "lesson-topic"
      ? renderLessonTopic(S.doc.topic)
      : renderLessonsOverview(S.tree);
    article.replaceChildren(...page);
    return true;
  }

  let nodes;
  try {
    nodes = await mdToNodes(articleMarkdown(), { basePath: S.doc.path, mode: S.tree?.mode });
  } catch (err) {
    if (seq !== articleSeq) return false;
    S.mdError = String(err?.message || err);
    nodes = document.createElement("div");
    nodes.append(
      el("p", { class: "parse-error" }, ["This document could not be rendered; showing its source instead."]),
      el("pre", {}, [el("code", {}, [S.doc.md])])
    );
  }

  if (seq !== articleSeq) return false;

  article.textContent = "";
  const heading = nodes.querySelector("h1");
  if (heading) heading.remove();

  if (S.doc.issue) article.append(...issueHeader(S.doc, heading));
  else if (S.doc.kind === "module-file") article.append(...moduleFileHeader(S.doc));
  else if (S.doc.kind === "lesson") article.append(...renderLessonHeader(S.doc, heading));
  else {
    const eb = docEyebrow();
    if (eb) article.append(eb);
    article.append(heading || el("h1", {}, [S.doc.title]));
  }

  const body = el("div", { class: "prose" });
  body.append(...nodes.childNodes);
  article.append(body);
  return true;
}

export { renderArticle };
