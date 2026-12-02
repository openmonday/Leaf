/* Mutable page state. Views read it; only app.js, live.js, and the router write it. */
export const S = {
  model: null,
  route: { name: "overview" },
  doc: null,          // { path, md, meta, mtime, error? } for the open document
  railOpen: true,
  justDone: new Set(), // "view/node" keys that finished on the last refresh
};
