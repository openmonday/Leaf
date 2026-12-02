/* Markdown filename, size, heading, and section helpers shared by every lens. */
export const MAX_DOC_BYTES = 2 * 1024 * 1024;

export function isDocName(name) {
  return /\.(md|markdown)$/i.test(name);
}

/** Strip fenced code blocks so headings inside code are ignored. */
export function proseOnly(md) {
  return md.replace(/^```[\s\S]*?^```/gm, "").replace(/^~~~[\s\S]*?^~~~/gm, "");
}

export function headings(md) {
  return [...proseOnly(md).matchAll(/^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)].map((m) => ({
    level: m[1].length,
    text: m[2].replace(/[*`_]/g, "").trim(),
  }));
}

export function firstH1(md) {
  return headings(md).find((h) => h.level === 1)?.text || null;
}

export function titleCase(slug) {
  return String(slug).split(/[-_\s]+/).filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** The lines under a `## Heading` (any level), up to the next heading of the same or higher level. */
export function sectionLines(md, title, level = 2) {
  const lines = proseOnly(md).split(/\r?\n/);
  const want = title.toLowerCase();
  const start = lines.findIndex((line) => {
    const m = line.match(/^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/);
    return m && m[1].length === level && m[2].replace(/[*`_]/g, "").trim().toLowerCase() === want;
  });
  if (start === -1) return null;
  const out = [];
  for (const line of lines.slice(start + 1)) {
    const m = line.match(/^(#{1,6})[ \t]+/);
    if (m && m[1].length <= level) break;
    out.push(line);
  }
  return out;
}

export function bullets(lines) {
  return (lines || [])
    .filter((line) => /^\s*(?:[-*+]|\d+\.)\s+\S/.test(line))
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim());
}

/** First prose paragraph of a block of lines, flattened to one line. */
export function firstParagraph(lines, max = 220) {
  const text = [];
  for (const line of lines || []) {
    if (!line.trim()) {
      if (text.length) break;
      continue;
    }
    if (/^\s*(#|[-*+]\s|\d+\.\s|>|\||```|---)/.test(line)) {
      if (text.length) break;
      continue;
    }
    text.push(line.trim());
  }
  const flat = text.join(" ").replace(/[*_`]/g, "").replace(/\s+/g, " ");
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** `Key: value` header lines between the H1 and the first `##` heading. */
export function headerFields(md) {
  const body = proseOnly(md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ""));
  const [header] = body.split(/^#{2,6}[ \t]+/m, 1);
  const fields = new Map();
  const dupes = new Set();
  for (const m of header.matchAll(/^([A-Za-z][A-Za-z ]{0,30}):[ \t]*(.*)$/gm)) {
    const key = m[1].trim().toLowerCase();
    if (fields.has(key)) dupes.add(key);
    else fields.set(key, m[2].trim());
  }
  return { fields, dupes };
}
