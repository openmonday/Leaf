/* Visible tree metadata used to decide whether a live refresh needs a render. */

function docsPaths(nodes) {
  const out = [];
  for (const node of nodes || []) {
    if (node.type === "file") out.push([node.path, node.title]);
    else out.push(...docsPaths(node.children));
  }
  return out;
}

function taskSignature(issue) {
  return [
    issue.slug,
    issue.specPath,
    issue.researchPath,
    issue.progress?.done,
    issue.progress?.total,
    (issue.tasks || []).map((t) => [t.path, t.status, t.statusRaw, t.title, t.blockedBy.join(",")]),
  ];
}

function treeSignature(tree) {
  if (!tree) return "";
  if (tree.mode === "lessons") {
    return JSON.stringify([tree.learner, tree.topics, tree.files, tree.diagnostics]);
  }
  if (tree.mode === "docs") {
    return JSON.stringify((tree.sections || []).map((s) => [s.key, s.kind, s.firstPath, docsPaths(s.tree)]));
  }
  return JSON.stringify({
    glossary: [tree.glossary?.path, tree.glossary?.exists],
    records: (tree.map?.records || []).map((r) => [r.path, r.title, r.type, r.since]),
    issues: (tree.issues || []).map(taskSignature),
    files: docsPaths(tree.files ? [tree.files] : []),
  });
}

export { treeSignature };
