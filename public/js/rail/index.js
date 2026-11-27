/* Choose the active rail and append diagnostics in every mode. */

import { S, docsMode, lessonsMode } from "../state.js";
import { rail, railBody, railLabel } from "../refs.js";
import { hashForEntry } from "../routing/hash.js";
import { renderLessonsRail } from "../lessons/rail.js";
import { contextRail } from "./context.js";
import { libraryRail } from "./library.js";
import { diagnosticBlock } from "./diagnostics.js";
import { revealDocsBranch } from "./tree.js";

function revealActive() {
  if (getComputedStyle(rail).overflowY !== "auto") return; // single column: rail does not scroll
  const all = rail.querySelectorAll('[aria-current="true"]');
  const b = all[all.length - 1];
  if (!b) return;
  const rr = rail.getBoundingClientRect();
  const br = b.getBoundingClientRect();
  if (br.top < rr.top + 8 || br.bottom > rr.bottom - 8) {
    b.scrollIntoView({ block: "nearest" });
  }
}

export function renderRail() {
  if (!lessonsMode()) revealDocsBranch(S.doc?.path);
  const { label, content } = lessonsMode()
    ? { label: "Lessons", content: renderLessonsRail(S.tree, hashForEntry(S.doc), S.justDone) }
    : docsMode() ? libraryRail() : contextRail();
  railLabel.textContent = label;
  railBody.replaceChildren(content);
  const diag = diagnosticBlock();
  if (diag) railBody.append(diag);
  requestAnimationFrame(revealActive);
}
