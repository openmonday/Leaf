/* Shareable hash routes: read the URL, write the current entry. */

import { S, docsMode, lessonsMode } from "../state.js";
import {
  defaultDocsEntry, docsEntryByTab, docsSection, entryForPath, firstOverviewEntry, overviewEntryForPath,
  issueBySlug, issueDocumentEntry, issuesOverviewEntry, moduleFileBySlug,
} from "./entries.js";
import { decodeDocPath, decodePathPart, encodeDocPath } from "./doc-path.js";
import {
  lessonDocumentHash, lessonsEntryForPath, lessonsEntryForTab, lessonsHashForEntry,
  lessonsOverviewEntry, readLessonsHash,
} from "../lessons/routes.js";

/** Return the hash for a document path. */
function hashForPath(path) {
  const t = S.tree;
  if (!t) return null;
  if (t.mode === "docs") return `#/docs/${encodeDocPath(path)}`;
  if (t.mode === "lessons") return lessonsHashForEntry(lessonsEntryForPath(t, path)) || lessonDocumentHash(path);
  const entry = entryForPath(path);
  return entry ? hashForEntry(entry) : `#/overview/${encodeDocPath(path)}`;
}

function hashForEntry(entry) {
  if (!entry) return null;
  if (lessonsMode()) return lessonsHashForEntry(entry);
  if (S.tree?.mode === "docs") return `#/docs/${encodeDocPath(entry.path)}`;
  if (entry.kind === "glossary") return "#/glossary";
  if (entry.kind === "module-file") return `#/map/${encodeDocPath(entry.moduleFile.slug)}`;
  if (entry.kind === "issues-overview") return "#/issues";
  if (entry.issue) {
    const issueHash = `#/issues/${encodeURIComponent(entry.issue.slug)}`;
    return entry.kind === "spec" ? issueHash : `${issueHash}/${entry.kind}`;
  }
  if (entry.tab === "overview" || entry.kind === "doc") return `#/overview/${encodeDocPath(entry.path)}`;
  return `#/${entry.tab}`;
}

function readDocsHash(raw) {
  if (raw === "docs") {
    const entry = defaultDocsEntry();
    return { tab: entry?.tab || "", entry };
  }
  if (!raw.startsWith("docs/")) return null;
  const encoded = raw.slice("docs/".length);
  if (!encoded) {
    const entry = defaultDocsEntry();
    return { tab: entry?.tab || "", entry };
  }

  const path = decodeDocPath(encoded);
  const entry = entryForPath(path);
  if (entry) return { tab: entry.tab, entry };

  // A section URL is valid too; opening it lands on that section's first file.
  const section = docsSection(path);
  if (section) return { tab: section.key, entry: docsEntryByTab(section.key) };
  return null;
}

function readHash(hash = location.hash) {
  if (lessonsMode()) return readLessonsHash(S.tree, hash);
  const raw = hash.replace(/^#\/?/, "");
  if (docsMode()) return readDocsHash(raw);
  if (!raw) return null;
  const parts = raw.split("/").filter(Boolean);
  const tab = parts[0];
  if (tab === "overview") {
    const encoded = raw.slice("overview".length).replace(/^\//, "");
    return { tab, entry: (encoded && overviewEntryForPath(decodeDocPath(encoded))) || firstOverviewEntry() };
  }
  if (tab === "glossary") return { tab, entry: entryForTab(tab) };
  if (tab === "map") {
    // The slug is the module file path below map/, so module folders survive.
    const moduleFile = parts[1] ? moduleFileBySlug(parts.slice(1).map(decodePathPart).join("/")) : null;
    if (moduleFile) return { tab, entry: entryForPath(moduleFile.path) };
    const first = (S.tree?.map?.moduleFiles || [])[0];
    return { tab, entry: first ? entryForPath(first.path) : null };
  }
  if (tab === "issues") {
    const [, slug, section] = /^issues\/([^/]+)(?:\/(modules|research))?$/.exec(raw) || [];
    const entry = slug ? issueDocumentEntry(issueBySlug(decodePathPart(slug)), section || "spec") : null;
    return { tab, entry: entry || issuesOverviewEntry() };
  }
  return null;
}

function writeHash(entry) {
  if (!entry) return writeTabHash(S.tab);
  history.replaceState(null, "", hashForEntry(entry));
}

function writeTabHash(tab) {
  if (lessonsMode()) return writeHash(lessonsEntryForTab(S.tree, tab));
  if (S.tree?.mode === "docs") {
    const section = docsSection(tab);
    const path = section && section.kind !== "overview" ? encodeURIComponent(tab) : "";
    history.replaceState(null, "", path ? `#/docs/${path}` : "#/docs");
    return;
  }
  history.replaceState(null, "", `#/${tab}`);
}

function defaultEntry() {
  const t = S.tree;
  if (!t) return null;
  if (t.mode === "docs") return defaultDocsEntry();
  if (t.mode === "lessons") return lessonsOverviewEntry();
  // Follow the selected tab, so a hidden section never wins by accident.
  return entryForTab(S.tab);
}

function entryForTab(tab) {
  if (lessonsMode()) return lessonsEntryForTab(S.tree, tab);
  if (S.tree?.mode === "docs") return docsEntryByTab(tab);
  if (tab === "overview") return firstOverviewEntry();
  if (tab === "glossary") {
    const glossary = S.tree?.glossary;
    return glossary?.exists ? entryForPath(glossary.path) : null;
  }
  if (tab === "map") {
    const first = (S.tree?.map?.moduleFiles || [])[0];
    return first ? entryForPath(first.path) : null;
  }
  return tab === "issues" ? issuesOverviewEntry() : null;
}

export { readHash, writeHash, writeTabHash, defaultEntry, entryForTab, hashForPath, hashForEntry };
