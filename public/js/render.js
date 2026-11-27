/* Render the whole page in the same order as the original client. */

import { S, docsMode, lessonsMode } from "./state.js";
import { configuredDefault, tabDefs } from "./tabs.js";
import { num } from "./context/tasks.js";
import { renderArticle } from "./article/index.js";
import { renderGraph } from "./graph/index.js";
import { renderRail } from "./rail/index.js";
import { brand, tabs } from "./refs.js";
import { lessonsOverviewHash } from "./lessons/routes.js";

function renderTabs() {
  const defs = tabDefs();
  tabs.replaceChildren();
  for (const { key, label } of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tab";
    b.dataset.tab = key;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(key === S.tab));
    b.textContent = label;
    const li = document.createElement("li");
    li.append(b);
    tabs.append(li);
  }

  const navigatingDocs = docsMode();
  const navigatingLessons = lessonsMode();
  const nav = tabs.closest("nav");
  if (nav) {
    nav.hidden = defs.length === 0;
    nav.setAttribute("aria-label", navigatingLessons ? "Lessons sections"
      : navigatingDocs ? "Document sections" : "Workspace sections");
  }
  if (brand) {
    const homeKey = navigatingDocs ? null : configuredDefault() || defs[0]?.key || "issues";
    const homeLabel = defs.find((d) => d.key === homeKey)?.label || "workspace";
    brand.href = navigatingLessons ? lessonsOverviewHash() : navigatingDocs ? "#/docs" : `#/${homeKey}`;
    brand.setAttribute("aria-label", navigatingLessons ? "leaf — lessons"
      : navigatingDocs ? "leaf — docs" : `leaf — ${homeLabel}`);
  }

  // With many sections the tab strip scrolls; keep the selected tab in view.
  if (nav) {
    requestAnimationFrame(() => {
      const active = tabs.querySelector('.tab[aria-selected="true"]');
      if (!active) return;
      const left = active.offsetLeft;
      const right = left + active.offsetWidth;
      if (left < nav.scrollLeft) nav.scrollLeft = left;
      else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth;
    });
  }
}

function docTitle() {
  if (!S.doc) return "leaf";
  if (S.doc.kind === "spec") return S.doc.issue.title;
  if (S.doc.kind === "task") return `${num(S.doc.task.n)} ${S.doc.task.title}`;
  if (S.doc.kind === "research") return `${S.doc.issue.title} · Research`;
  return S.doc.title;
}

let renderSeq = 0;

async function render() {
  const seq = ++renderSeq;
  document.title = S.doc ? `${docTitle()} · leaf` : "leaf";
  const applied = await renderArticle();
  if (!applied || seq !== renderSeq) return;
  renderGraph();
  renderRail();
  renderTabs();
}

export { render, renderTabs };
