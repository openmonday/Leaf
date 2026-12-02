/* Modules lens: a folder holding `interface.md` is a module. Its front matter
 * (`files`, `since`, `inputs`, `outputs`) and an optional `rules.md` beside it
 * describe the code it covers and the rules that code must keep.
 *
 * Module references (`inputs`) are matched by path suffix, so
 * `.ir/mods/store` and `mods/store` both find the same module. Folders that
 * also hold an issue `spec.md` are issue companions, not modules. */
import { bullets, firstH1, firstParagraph, headerFields, sectionLines, titleCase } from "../core/markdown.mjs";
import { asList, parseFrontMatter } from "../core/frontmatter.mjs";
import { summarize } from "./graph.mjs";
import { basename, dirname } from "./util.mjs";

const clean = (ref) => String(ref).trim().replace(/^\.?\//, "").replace(/\/+$/, "").replace(/\.md$/i, "").replace(/\/interface$/i, "");

function commonPrefix(dirs) {
  const parts = dirs.map((d) => d.split("/"));
  const first = parts[0] || [];
  let n = 0;
  while (n < first.length && parts.every((p) => p[n] === first[n])) n += 1;
  const shortest = Math.min(...parts.map((p) => p.length));
  return first.slice(0, Math.min(n, shortest - 1)).join("/");
}

export const modulesLens = {
  id: "modules",
  label: "Modules",
  async scan(ctx) {
    const diagnostics = [];
    const found = [];
    for (const file of ctx.md.filter((f) => basename(f.path).toLowerCase() === "interface.md")) {
      const dir = dirname(file.path);
      const siblings = ctx.byDir.get(dir) || [];
      const spec = siblings.find((f) => basename(f.path).toLowerCase() === "spec.md");
      if (spec) {
        const { fields } = headerFields((await ctx.readText(spec.path)) || "");
        if (fields.has("status") || fields.has("blocked by")) continue;
      }
      const md = await ctx.readText(file.path);
      if (md == null) continue;
      const rules = siblings.find((f) => basename(f.path).toLowerCase() === "rules.md");
      found.push({ file, dir, md, rules, rulesMd: rules ? await ctx.readText(rules.path) : null });
    }
    if (!found.length) return { views: [], docs: [], diagnostics };

    const prefix = commonPrefix(found.map((m) => m.dir));
    const idOf = (dir) => (prefix ? dir.slice(prefix.length + 1) : dir) || basename(dir);
    const byDir = new Map(found.map((m) => [m.dir, m]));
    const resolve = (ref) => {
      const want = clean(ref);
      const exact = byDir.get(want);
      if (exact) return exact;
      return found.find((m) => m.dir.endsWith(`/${want}`)) || null;
    };

    const nodes = found.map((m) => {
      const { data, body } = parseFrontMatter(m.md);
      const files = asList(data.files);
      const since = data.since ? String(data.since) : null;
      const role = firstParagraph(sectionLines(body, "Role")) || firstParagraph(body.split(/\r?\n/).slice(1));
      const entries = bullets(sectionLines(body, "Interface"));
      const rulesBody = m.rulesMd ? parseFrontMatter(m.rulesMd).body : "";
      const rules = bullets(sectionLines(rulesBody, "Rules"));
      const breaches = bullets(sectionLines(rulesBody, "Breaches")).filter((b) => !/^none$/i.test(b));
      if (!files.length) diagnostics.push({ severity: "warn", path: m.file.path, message: "front matter lists no files" });
      if (!since) diagnostics.push({ severity: "warn", path: m.file.path, message: "front matter has no since commit" });
      const inputs = asList(data.inputs);
      const outputs = asList(data.outputs);
      return {
        id: idOf(m.dir),
        dir: m.dir,
        title: firstH1(body) || titleCase(basename(m.dir)),
        status: breaches.length ? "breach" : "ok",
        statusRaw: null,
        summary: role,
        group: dirname(idOf(m.dir)) || null,
        deps: [],
        refs: { inputs, outputs },
        meta: [
          ...(since ? [{ label: "Since", value: since, code: true }] : []),
          ...(files.length ? [{ label: "Files", values: files, code: true }] : []),
        ],
        badges: [
          ...(entries.length ? [{ text: `${entries.length} interface entr${entries.length === 1 ? "y" : "ies"}`, tone: "neutral" }] : []),
          ...(rules.length ? [{ text: `${rules.length} rule${rules.length === 1 ? "" : "s"}`, tone: "neutral" }] : []),
          ...(breaches.length ? [{ text: `${breaches.length} breach${breaches.length === 1 ? "" : "es"}`, tone: "bad" }] : []),
        ],
        docs: [
          { role: "interface", label: "Interface", path: m.file.path },
          ...(m.rules ? [{ role: "rules", label: "Rules", path: m.rules.path }] : []),
        ],
        breaches,
      };
    });

    // inputs and outputs describe the same edge from two ends; take their union.
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const idFor = (ref) => { const hit = resolve(ref); return hit ? idOf(hit.dir) : null; };
    for (const node of nodes) {
      for (const ref of node.refs.inputs) {
        const id = idFor(ref);
        if (id && id !== node.id) node.deps.push(id);
        else if (!id) diagnostics.push({ severity: "warn", path: node.docs[0].path, message: `input "${ref}" matches no module` });
      }
      for (const ref of node.refs.outputs) {
        const id = idFor(ref);
        if (id && id !== node.id) byId.get(id).deps.push(node.id);
        else if (!id) diagnostics.push({ severity: "warn", path: node.docs[0].path, message: `output "${ref}" matches no module` });
      }
    }
    for (const node of nodes) {
      node.deps = [...new Set(node.deps)];
      node.state = node.status;
      delete node.refs;
    }
    nodes.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

    const slug = "map";
    const view = {
      lens: "modules", lensLabel: "Modules", slug,
      title: "Module map",
      path: prefix,
      noun: ["module", "modules"],
      presentations: ["cards", "graph"],
      nodes: nodes.map(({ dir: _d, ...n }) => n),
      summary: summarize(nodes),
    };
    const docs = nodes.flatMap((n) => n.docs.map((d) => ({ ...d, view: `modules/${slug}`, node: n.id })));
    return { views: [view], docs, diagnostics };
  },
};
