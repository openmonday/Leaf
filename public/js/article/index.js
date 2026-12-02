/* A document page: breadcrumb, lens context, title, properties, body, and
 * previous / next links. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { contextsFor, siblingsOf } from "../model.js";
import { empty } from "../ui/components.js";
import { baseName, dirName, relTime } from "../util.js";
import { contextCard } from "./context.js";
import { bindAnchors, renderMarkdown } from "./markdown.js";
import { buildToc } from "./toc.js";

let seq = 0;

const stem = (p) => baseName(p).replace(/\.(md|markdown)$/i, "");

function readingTime(md) {
  const cjk = (md.match(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const words = (md.replace(/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ").match(/[\p{L}\p{N}']+/gu) || []).length;
  return Math.max(1, Math.round(words / 220 + cjk / 420));
}

function properties(meta) {
  const entries = Object.entries(meta || {}).filter(([, v]) => v != null && v !== "");
  if (!entries.length) return null;
  return el("details", { class: "props" }, [
    el("summary", {}, [icon("hash", 13), `Properties · ${entries.length}`]),
    el("dl", {}, entries.map(([k, v]) => el("div", {}, [
      el("dt", {}, [k]),
      el("dd", {}, Array.isArray(v) ? v.map((x) => el("code", {}, [String(x)])) : [String(v)]),
    ]))),
  ]);
}

function crumbs(path) {
  const dir = dirName(path);
  const parts = dir ? dir.split("/") : [];
  return el("nav", { class: "crumbs", "aria-label": "Location" }, [
    el("a", { href: href.overview() }, [S.model.name]),
    ...parts.flatMap((p) => [icon("chevron", 12), el("span", {}, [p])]),
  ]);
}

function pager(path) {
  const { prev, next } = siblingsOf(path);
  if (!prev && !next) return null;
  const link = (d, dir) => d ? el("a", { class: `pager-link is-${dir}`, href: href.doc(d.path), rel: dir }, [
    el("span", { class: "eyebrow" }, [dir === "prev" ? "Previous" : "Next"]),
    el("span", { class: "pager-title" }, dir === "prev" ? [icon("arrowLeft", 14), stem(d.path)] : [stem(d.path), icon("arrowRight", 14)]),
  ]) : el("span");
  return el("nav", { class: "pager", "aria-label": "Neighbouring documents" }, [link(prev, "prev"), link(next, "next")]);
}

export async function renderArticle(host, scroller) {
  const mine = ++seq;
  const doc = S.doc;
  const path = S.route.path;
  if (!doc || doc.error) {
    host.replaceChildren(el("div", { class: "page narrow" }, [
      empty("Can’t open this document", doc?.error ? "It may have moved or been deleted." : "Loading…", "alert"),
    ]));
    return;
  }

  let body;
  try {
    body = await renderMarkdown(doc.md, { basePath: path });
  } catch (err) {
    body = el("div", {}, [
      el("p", { class: "parse-error" }, ["This document could not be rendered; showing its source instead."]),
      el("pre", {}, [el("code", {}, [doc.md])]),
    ]);
    console.error(err);
  }
  if (mine !== seq) return;

  // Lift the first H1 into the page title so it sits above the context card's siblings.
  const h1 = body.querySelector("h1");
  const title = h1 ? h1.textContent.replace(/#$/, "").trim() : stem(path);
  if (h1) h1.remove();

  const prose = el("div", { class: "prose" });
  prose.append(...body.childNodes);
  bindAnchors(prose, scroller);

  const contexts = contextsFor(path);
  const toc = buildToc(prose, scroller);
  const mins = readingTime(doc.md);

  host.replaceChildren(el("div", { class: `article-page${toc ? " has-toc" : ""}` }, [
    el("article", { class: "article" }, [
      crumbs(path),
      ...contexts.map((c) => contextCard(c, path)),
      el("h1", { class: "doc-title" }, [title]),
      el("p", { class: "doc-meta" }, [
        el("span", { title: path }, [icon("file", 13), baseName(path)]),
        el("span", {}, [icon("clock", 13), `${mins} min read`]),
        doc.mtime ? el("span", { title: new Date(doc.mtime).toLocaleString() }, [`Updated ${relTime(doc.mtime)}`]) : null,
      ]),
      contexts.length ? null : properties(doc.meta),
      prose,
      pager(path),
    ]),
    toc,
  ]));
  document.title = `${title} · ${S.model.app}`;
}
