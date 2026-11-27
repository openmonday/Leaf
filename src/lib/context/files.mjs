/* The workspace Overview shows Markdown files under .context/, except for
 * reference checkouts. The focused tabs use the separate Context scanners. */
import fs from "node:fs/promises";
import path from "node:path";
import { countFiles, discoverMarkdown, sortNodes } from "../documents/tree.mjs";
import { REFERENCE_DIR } from "./workspace.mjs";

export async function scanWorkspaceFiles(assist) {
  const root = await fs.realpath(assist);
  const top = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  const { nodes, truncated } = await discoverMarkdown(root, top, {
    isDocument: (name) => /\.md$/i.test(name),
    skipRoot: (name) => name === REFERENCE_DIR,
  });
  const children = sortNodes(nodes);
  const name = path.basename(root) || "Workspace";
  return { type: "dir", name, title: name, path: "", count: countFiles(children), children, truncated };
}
