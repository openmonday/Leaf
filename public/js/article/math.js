/* LaTeX math with KaTeX.
 *
 * Formulas are lifted out of the Markdown *before* it is parsed and put back
 * after. Markdown never sees a formula, so `_`, `*`, `|`, `<`, `\\`, and `\{`
 * inside math cannot be eaten as emphasis, table cells, HTML, or escapes, and
 * a formula can contain blank lines or sit in a list, a table, or a quote.
 *
 * Delimiters: `$…$` and `\(…\)` inline; `$$…$$`, `\[…\]`, and bare
 * `\begin{align}…\end{align}` display. `$` follows the pandoc rules, so
 * "costs $5 or $10" stays text and `$x$是` works next to CJK text. Code spans
 * and fenced blocks stay literal. KaTeX loads on the first document that
 * actually contains a formula. */

const KATEX_SCRIPT = "/katex/katex.min.js";
const KATEX_MHCHEM = "/katex/mhchem.min.js";
const KATEX_STYLE = "/katex/katex.min.css";

const OPEN = "\uE000";
const CLOSE = "\uE001";
export const PLACEHOLDER = new RegExp(`${OPEN}(\\d+)${CLOSE}`, "g");

const ENVS = "equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|math";
const ENV_START = new RegExp(`^\\\\begin\\{((?:${ENVS})\\*?)\\}`);
const MAX_INLINE = 2000;
const MAX_DISPLAY = 30000;

/** Macros commonly used in notes that KaTeX does not define itself. */
export const DEFAULT_MACROS = {
  "\\bm": "\\boldsymbol{#1}",
  "\\mathbbm": "\\mathbb{#1}",
  "\\mathds": "\\mathbb{#1}",
  "\\argmax": "\\operatorname*{arg\\,max}",
  "\\argmin": "\\operatorname*{arg\\,min}",
  "\\operatornamewithlimits": "\\operatorname*{#1}",
  "\\hdots": "\\dots",
  "\\abs": "\\left\\lvert #1 \\right\\rvert",
  "\\norm": "\\left\\lVert #1 \\right\\rVert",
  "\\eqref": "\\text{(#1)}",
  "\\tcode": "\\texttt{#1}",
};

const escapeHtml = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function backslashesBefore(s, i) {
  let n = 0;
  for (let k = i - 1; k >= 0 && s[k] === "\\"; k -= 1) n += 1;
  return n;
}

/** Index of the first unescaped `needle` at or after `from`, or -1. */
function findClose(s, needle, from, limit) {
  for (let i = s.indexOf(needle, from); i !== -1 && i - from <= limit; i = s.indexOf(needle, i + 1)) {
    if (backslashesBefore(s, i) % 2 === 0) return i;
  }
  return -1;
}

/** Closing `$` of an inline formula opened at `open`, pandoc rules; -1 if none. */
function findInlineClose(s, open) {
  const first = s[open + 1];
  if (first === undefined || /\s/.test(first) || first === "$") return -1;
  for (let i = open + 1; i < s.length && i - open <= MAX_INLINE; i += 1) {
    const c = s[i];
    if (c === "\\") { i += 1; continue; }
    if (c === "\n" && /^\n[ \t>]*\n/.test(s.slice(i, i + 40))) return -1; // paragraph break
    if (c === "$") {
      if (/\s/.test(s[i - 1]) || /[0-9]/.test(s[i + 1] || "")) return -1;
      return i;
    }
  }
  return -1;
}

/** A backtick run's matching closing run (same length), or -1. */
function findCodeClose(s, from, len) {
  const re = /`+/g;
  re.lastIndex = from;
  for (let m = re.exec(s); m; m = re.exec(s)) if (m[0].length === len) return m.index;
  return -1;
}

function scanText(s, take) {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "`") {
      let len = 1;
      while (s[i + len] === "`") len += 1;
      const close = findCodeClose(s, i + len, len);
      const end = close === -1 ? i + len : close + len;
      out += s.slice(i, end);
      i = end;
      continue;
    }
    if (c === "\\") {
      const next = s[i + 1];
      if (next === "(" || next === "[") {
        const closer = next === "(" ? "\\)" : "\\]";
        const close = s.indexOf(closer, i + 2);
        if (close !== -1 && close - i <= MAX_DISPLAY && s.slice(i + 2, close).trim()) {
          out += take(s.slice(i + 2, close), next === "[", s.slice(i, close + 2));
          i = close + 2;
          continue;
        }
      } else if (next === "b") {
        const env = ENV_START.exec(s.slice(i, i + 40));
        if (env) {
          const end = `\\end{${env[1]}}`;
          const close = s.indexOf(end, i);
          if (close !== -1 && close - i <= MAX_DISPLAY) {
            const raw = s.slice(i, close + end.length);
            out += take(raw, true, raw);
            i = close + end.length;
            continue;
          }
        }
      }
      out += c + (next ?? "");
      i += 2;
      continue;
    }
    if (c === "$") {
      if (s[i + 1] === "$") {
        const close = findClose(s, "$$", i + 2, MAX_DISPLAY);
        if (close !== -1 && s.slice(i + 2, close).trim()) {
          out += take(s.slice(i + 2, close), true, s.slice(i, close + 2));
          i = close + 2;
          continue;
        }
        out += "$$";
        i += 2;
        continue;
      }
      const close = findInlineClose(s, i);
      if (close !== -1) {
        out += take(s.slice(i + 1, close), false, s.slice(i, close + 1));
        i = close + 1;
        continue;
      }
    }
    out += c;
    i += 1;
  }
  return out;
}

/** Replace every formula with a placeholder; returns the text and the formulas. */
export function extractMath(md) {
  const items = [];
  const take = (tex, display, raw) => {
    items.push({ tex: tex.replace(/^[ \t>]*\n|\n[ \t>]*$/g, "").replace(/\n[ \t]*>[ \t]?/g, "\n").trim(), display, raw });
    return `${OPEN}${items.length - 1}${CLOSE}`;
  };

  // Fenced code blocks pass through untouched; everything else is scanned.
  const lines = md.split("\n");
  const out = [];
  let text = [];
  let fence = null;
  const flush = () => { if (text.length) out.push(scanText(text.join("\n"), take)); text = []; };
  for (const line of lines) {
    if (fence) {
      out.push(line);
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      continue;
    }
    const open = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (open) { flush(); out.push(line); fence = open[1]; continue; }
    text.push(line);
  }
  flush();
  // `text` chunks were joined with "\n"; re-join the whole with the same separator.
  return { text: out.join("\n"), items };
}

/* ---------- KaTeX loading and rendering ---------- */

let loading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.append(s);
  });
}

function loadStyle(href) {
  return new Promise((resolve) => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    l.onload = resolve;
    l.onerror = resolve; // unstyled formulas beat a broken page
    document.head.append(l);
  });
}

export function ensureKatex() {
  if (window.katex?.renderToString) return Promise.resolve(window.katex);
  loading ||= (async () => {
    const style = loadStyle(KATEX_STYLE);
    await loadScript(KATEX_SCRIPT);
    await loadScript(KATEX_MHCHEM).catch(() => {}); // \ce{…} is optional
    await style;
    if (!window.katex?.renderToString) throw new Error("KaTeX did not load");
    return window.katex;
  })().catch((err) => { loading = null; throw err; });
  return loading;
}

const trust = (ctx) => ctx.command === "\\href" && /^https?:\/\//i.test(ctx.url || "");

/** Render each formula to an HTML string, sharing macros across the document. */
export async function renderMathItems(items) {
  if (!items.length) return [];
  let katex;
  try {
    katex = await ensureKatex();
  } catch {
    return items.map((item) => `<code class="math-fallback">${escapeHtml(item.raw)}</code>`);
  }
  const macros = { ...DEFAULT_MACROS };
  return items.map((item) => {
    try {
      return katex.renderToString(item.tex, {
        displayMode: item.display, throwOnError: false, strict: "ignore", trust, macros, output: "htmlAndMathml",
      });
    } catch {
      return `<code class="math-fallback">${escapeHtml(item.raw)}</code>`;
    }
  });
}

export function restoreMath(html, rendered) {
  return html.replace(PLACEHOLDER, (_, i) => rendered[Number(i)] ?? "");
}
