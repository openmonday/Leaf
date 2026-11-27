/* Mutable page state and its active content mode. */

export const S = {
  tab: "issues",
  tree: null,
  doc: null,
  mdError: null,
  justDone: new Set(),
  graphSig: "",
};

export const docsMode = () => S.tree?.mode === "docs";
export const lessonsMode = () => S.tree?.mode === "lessons";
