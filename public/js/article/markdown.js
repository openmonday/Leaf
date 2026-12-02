/* Markdown → a sanitized DOM fragment, with math, highlighting, callouts, and
 * in-app links. The result is ready to append to the article. */
import { href } from "../router.js";
import { icon, el } from "../dom.js";
import { decodePath, resolvePath } from "../util.js";
import { extractMath, renderMathItems, restoreMath } from "./math.js";

const DOC_RE = /\.(md|markdown)$/i;
const ASSET_RE = /\.(png|jpe?g|gif|webp|avif|svg|ico|pdf|txt|json|zip|mp4|webm|mp3|wav)$/i;
const EXTERNAL_RE = /^[a-z][a-z0-9+.-]*:/i;

export const slugify = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

/* ---------- sanitizing ---------- */

const DROP = "script, iframe, object, embed, link, meta, style, base, form, frame, frameset";

function sanitize(root) {
  root.querySelectorAll(DROP).forEach((n) => n.remove());
  for (const node of root.querySelectorAll("*")) {
    for (const attr of [...node.attributes]) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase().replace(/[\u0000-\u0020]/g, "");
      if (name.startsWith("on") || name === "srcdoc") node.removeAttribute(attr.name);
      else if (["href", "src", "xlink:href", "action", "formaction"].includes(name) && /^(javascript|vbscript|data:text\/html)/.test(value)) {
        node.removeAttribute(attr.name);
      }
    }
  }
}

/* ---------- links ---------- */

function localTarget(value, basePath, isImage) {
  if (!value || value.startsWith("#") || value.startsWith("//") || EXTERNAL_RE.test(value)) return null;
  const m = String(value).match(/^([^?#]*)(.*)$/);
  const path = m?.[1] || "";
  if (!path) return null;
  const resolved = path.startsWith("/") ? resolvePath("", path.slice(1)) : resolvePath(basePath, path);
  if (!resolved) return null;
  if (!isImage && DOC_RE.test(resolved)) return href.doc(resolved);
  if (ASSET_RE.test(path)) {
    const extra = m[2].startsWith("?") ? `&${m[2].slice(1)}` : "";
    return `/api/asset?path=${encodeURIComponent(resolved)}${extra}`;
  }
  return null;
}

function rewriteLinks(root, basePath) {
  for (const a of root.querySelectorAll("a[href]")) {
    const raw = a.getAttribute("href");
    const next = localTarget(raw, basePath, false);
    if (next) a.setAttribute("href", next);
    else if (EXTERNAL_RE.test(raw) || raw.startsWith("//")) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
      a.classList.add("external");
    }
  }
  for (const img of root.querySelectorAll("img[src]")) {
    const next = localTarget(img.getAttribute("src"), basePath, true);
    if (next) img.setAttribute("src", next);
    img.setAttribute("loading", "lazy");
  }
}

/* ---------- code ---------- */

function highlightCode(root) {
  const hljs = window.hljs;
  for (const pre of root.querySelectorAll("pre")) {
    const code = pre.querySelector(":scope > code");
    if (!code) continue;
    const text = code.textContent || "";
    const language = (code.className.match(/\blanguage-([^\s]+)/) || [])[1] || "";
    if (hljs && text.trim()) {
      try {
        if (language && hljs.getLanguage(language)) {
          code.innerHTML = hljs.highlight(text, { language, ignoreIllegals: true }).value;
          code.classList.add("hljs");
        } else if (!language) {
          const auto = hljs.highlightAuto(text);
          if (auto.language && auto.relevance >= 2) { code.innerHTML = auto.value; code.classList.add("hljs"); }
        }
      } catch { /* leave the block readable */ }
    }
    const label = el("span", { class: "code-lang" }, [language || "text"]);
    const copy = el("button", { type: "button", class: "code-copy", title: "Copy code", "aria-label": "Copy code" }, [icon("copy", 14)]);
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text.replace(/\n$/, ""));
        copy.replaceChildren(icon("check", 14));
        copy.classList.add("is-copied");
        setTimeout(() => { copy.replaceChildren(icon("copy", 14)); copy.classList.remove("is-copied"); }, 1400);
      } catch { /* clipboard blocked */ }
    });
    const wrap = el("div", { class: "code-block" }, [el("div", { class: "code-bar" }, [label, copy])]);
    pre.replaceWith(wrap);
    wrap.append(pre);
  }
}

/* ---------- structure ---------- */

const CALLOUTS = {
  note: ["Note", "info"], tip: ["Tip", "sparkle"], important: ["Important", "flag"],
  warning: ["Warning", "alert"], caution: ["Caution", "alert"],
};

function calloutify(root) {
  for (const quote of root.querySelectorAll("blockquote")) {
    const first = quote.firstElementChild;
    const m = first?.tagName === "P" && first.textContent.match(/^\s*\[!(note|tip|important|warning|caution)\]\s*/i);
    if (!m) continue;
    const kind = m[1].toLowerCase();
    const walker = document.createTreeWalker(first, NodeFilter.SHOW_TEXT);
    const t = walker.nextNode();
    if (t) t.nodeValue = t.nodeValue.replace(/^\s*\[![a-z]+\]\s*/i, "");
    if (!first.textContent.trim() && !first.querySelector("*")) first.remove();
    const [label, ic] = CALLOUTS[kind];
    const box = el("aside", { class: "callout", "data-kind": kind }, [
      el("p", { class: "callout-title" }, [icon(ic, 15), label]),
      el("div", { class: "callout-body" }),
    ]);
    box.querySelector(".callout-body").append(...quote.childNodes);
    quote.replaceWith(box);
  }
}

function wrapTables(root) {
  for (const table of root.querySelectorAll("table")) {
    const wrap = el("div", { class: "table-wrap" });
    table.replaceWith(wrap);
    wrap.append(table);
  }
}

/** Plain text of a heading, without the KaTeX accessibility markup. */
export function headingText(h) {
  const clone = h.cloneNode(true);
  clone.querySelectorAll(".katex-mathml, .heading-anchor").forEach((n) => n.remove());
  return clone.textContent.trim();
}

function identify(root) {
  const used = new Set();
  for (const h of root.querySelectorAll("h1, h2, h3, h4")) {
    const base = slugify(headingText(h)) || "section";
    let id = base;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
    used.add(id);
    h.id = id;
    h.append(el("a", { class: "heading-anchor", href: `#${id}`, "aria-label": "Link to this section", tabindex: "-1" }, ["#"]));
  }
}

export async function renderMarkdown(md, { basePath = "" } = {}) {
  const { text, items } = extractMath(md);
  const rendered = await renderMathItems(items);
  const html = window.marked.parse(text, { gfm: true, breaks: false });
  const holder = document.createElement("div");
  holder.innerHTML = html;
  sanitize(holder);
  if (items.length) holder.innerHTML = restoreMath(holder.innerHTML, rendered);
  rewriteLinks(holder, basePath);
  calloutify(holder);
  wrapTables(holder);
  highlightCode(holder);
  identify(holder);
  return holder;
}

/** Scroll to an in-page `#heading` link without touching the hash route. */
export function bindAnchors(root, scroller) {
  root.addEventListener("click", (ev) => {
    const a = ev.target.closest?.('a[href^="#"]');
    if (!a) return;
    const raw = a.getAttribute("href");
    if (raw.startsWith("#/")) return;
    ev.preventDefault();
    const target = root.querySelector(`[id="${CSS.escape(decodePath(raw.slice(1)))}"]`);
    target?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    void scroller;
  });
}
