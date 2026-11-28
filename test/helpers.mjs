/* Shared temporary-workspace fixtures for the node:test suite. */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const SPEC_MD = `# Demo

Status: pending
Blocked by: None

## Problem Statement

A fixture issue.

## Solution

Build it.

## Scenarios

1. Opening this issue shows the expected spec.

## Implementation Decisions

Keep it small. Testing: assert the contract.

## Constraints

- Keep it read-only: no writes.

**Supersedes:** None

## Out of Scope

Everything else.

## Verification
`;

export const MODULES_MD = `# Demo: modules

Base: 0123456789abcdef0123456789abcdef01234567

## Change set

A fixture module.

## Dependency chain

## Contracts

## Interface changes

None.

## Tests
`;

export const MODULE_FILE_MD = `---
type: feat
files:
  - src/one.mjs
since: 0123456
---

# One

## Feature

Does one thing.

## Constraints

- Keep it.

## Architecture

It works.
`;

export async function makeWorkspace() {
  const root = await mkdtemp(path.join(os.tmpdir(), "leaf-test-"));
  const ws = path.join(root, ".context");
  const issue = path.join(ws, "issues", "demo");
  await mkdir(issue, { recursive: true });
  await mkdir(path.join(ws, "map"), { recursive: true });
  await mkdir(path.join(ws, "reference", "other"), { recursive: true });

  await writeFile(
    path.join(ws, "GLOSSARY.md"),
    "# Glossary\n\n## Workspace\n\nThe workspace.\n\n## Issue\n\nA unit of work.\n",
  );
  await writeFile(path.join(ws, "map", "one.md"), MODULE_FILE_MD);
  await writeFile(path.join(issue, "spec.md"), SPEC_MD);
  await writeFile(path.join(issue, "modules.md"), MODULES_MD);
  await writeFile(path.join(ws, "reference", "other", "README.md"), "# Other project\n");

  return {
    root,
    ws,
    issue,
    reference: path.join(ws, "reference"),
    cleanup: () => rm(root, { recursive: true, force: true }),
  };
}

export function lesson(slug, status = "planned", requires = []) {
  return { slug, title: slug, objective: `Learn ${slug}`, requires, status };
}

export async function makeLessons(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "leaf-lessons-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const lessonsRoot = path.join(root, ".lessons");
  await mkdir(lessonsRoot);
  const put = async (rel, text = "# Document\n") => {
    const file = path.join(lessonsRoot, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  };
  const roadmap = (topic, entries, extra = {}) => put(`${topic}/roadmap.json`, JSON.stringify({
    title: `${topic} roadmap`, goal: "Master this topic", lessons: entries, ...extra,
  }));
  return { root, lessonsRoot, put, roadmap };
}
