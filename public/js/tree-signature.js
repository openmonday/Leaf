/* Visible tree metadata used to decide whether a live refresh needs a render. */

function docsPaths(nodes) {
  const out = [];
  for (const node of nodes || []) {
    if (node.type === "file") out.push([node.path, node.title]);
    else out.push(...docsPaths(node.children));
  }
  return out;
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
    map: [tree.map?.path, (tree.map?.moduleFiles || []).map(({ path, title, type, since }) => [path, title, type, since])],
    issues: tree.issues || [],
    files: docsPaths(tree.files ? [tree.files] : []),
    diagnostics: tree.diagnostics || [],
  });
}

export { treeSignature };
