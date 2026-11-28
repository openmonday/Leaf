# leaf usage and API

A live, read-only view of a `.context/` workspace, a `.lessons/` learning
collection, or any folder of Markdown.
Edit the files in any editor; the page follows.

No dependencies, no build step. Node 18+. For the source layout, see the
[README](../README.md#layout).

## Commands

```text
leaf [open] [path] [options]
leaf list [--json]
leaf kill (--all | <pid>...) [--force]
leaf config [command]
leaf help [command]
```

`open` is the default command, so `leaf notes` and `leaf open notes` are the
same. The first positional token is a command only when it is not escaped by
`--`. A folder literally named `list` therefore opens with `leaf open list` or
`leaf -- list`; `leaf list` always lists servers.

The CLI follows these conventions:

- Commands are lowercase verbs: `open`, `list`, `kill`, `config`, `help`.
- Options use kebab-case long names: `--port`, `--no-open`, `--json`.
- Boolean options never take a value; use `--no-<option>` for a negation.
- Value options accept `--name value` or `--name=value`.
- `--` ends option parsing, and `-h` / `--help` prints help.

## Open a path

```bash
npm link                                # once, makes `leaf` global
leaf                                    # current folder
leaf .context                           # workspace view
leaf .lessons                           # Lessons overview
leaf --check .lessons                   # check without starting a server
leaf .lessons/python                    # Python files as a Markdown library
leaf .context/issues/demo/spec.md       # open that file as Markdown
leaf ~/notes                            # Markdown library
leaf ~/notes/guides/install.md          # open that document
```

Only the target's final name and whether it's a folder or file determine the mode:

| Target | Mode |
| --- | --- |
| a folder named exactly `.context` | Context workspace |
| a folder named exactly `.lessons` | standalone Lessons |
| any other folder | Markdown library at that folder |
| a Markdown file | Markdown library at its containing folder, opened to the file |
| another non-Markdown file | error |

Leaf doesn't inspect the folder for markers, look for special child folders, or
inherit a mode from a parent folder. The selected workspace or Lessons root is
the folder you opened, not the project root. To see issues, module files, or
lesson roadmaps, open the special folder itself and use the browser navigation.
In Context mode, `reference/` is excluded from workspace content.

With a file, the browser opens automatically. Options: `--no-open`,
`--port <n>`, `--host <addr>`, `--quiet`. `--check` scans the selected mode and
exits without opening a browser or starting a server.

For development without the global link:

```bash
npm start                               # .context, http://127.0.0.1:7777
npm run check                           # check this checkout's .context
npm test                                # run the test suite
node src/leaf.mjs ~/notes --open
node src/leaf.mjs /path/to/project/.context --check
node src/leaf.mjs .lessons --check
```

Projects provide the Markdown under `.context/`. Keep the shell, styles,
browser client, and scanner in Leaf; do not copy or customize them per project.
See [Read-only API](#read-only-api) for the data contract.

## Running servers

Each listening server writes a registry entry under
`$XDG_STATE_HOME/leaf/servers/<pid>.json` (default
`~/.local/state/leaf/servers`), and removes it on exit. `LEAF_STATE_DIR`
overrides the directory. These entries are advisory; the HTTP server never
depends on them.

```bash
leaf list                               # PID, PORT, MODE, URL, TARGET
leaf list --json                        # the full server entries
leaf kill 48213                         # stop by PID with SIGTERM
leaf kill 48213 48214                   # stop several servers
leaf kill --all                         # stop every visible server
leaf kill --force 48213                 # SIGKILL instead of SIGTERM
```

`list` prunes entries whose PID is no longer alive. `kill` accepts only PIDs
shown by `list`; validate every PID before sending any signal, and refuse to
mix `--all` with PIDs.

## Settings

Workspace top-tab order, visibility, and the landing tab are global settings,
changed through `leaf config` (Markdown libraries keep their folder tabs):

```bash
leaf config                              # show settings and the file path
leaf config order issues map glossary
leaf config default issues
leaf config hide map
leaf config unhide map
leaf config reset
```

`order` sets the tab order, `default` picks the tab that opens when no document
is named, and `hide` removes a tab from the top bar (its routes still work).
**Overview** is always the first workspace tab; the configurable sections are
`glossary`, `map`, and `issues`. The old names `context`, `architecture`, and
`features` are accepted as aliases so an existing config file keeps working.
The file lives at `~/.config/leaf/config.json`; `XDG_CONFIG_HOME` moves it and
`LEAF_CONFIG` points at another file. A long-running server reads the file per
request, so a browser reload applies the change.

## Hash routes

The URL fragment identifies the open view or document, so it can be bookmarked.

| Route | Document |
| --- | --- |
| `#/overview` | the first Markdown file in `.context/` |
| `#/overview/<path>` | any Markdown file under `.context/` |
| `#/glossary` | `.context/GLOSSARY.md` |
| `#/map` | the first module file |
| `#/map/<module-path>` | `.context/map/<module-path>.md`; folders become path segments, e.g. `#/map/server/http` |
| `#/issues` | the workspace-wide issue blocker graph |
| `#/issues/<slug>` | `.context/issues/<slug>/spec.md` |
| `#/issues/<slug>/modules` | `.context/issues/<slug>/modules.md`, the issue's module map |
| `#/issues/<slug>/research` | `.context/issues/<slug>/research.md`, if present |
| `#/docs/<path>` | a document in a Markdown library or loose Markdown in Lessons |
| `#/lessons` | Lessons Overview |
| `#/lessons/<topic>` | roadmap, first lesson if no usable roadmap, or topic empty state |
| `#/lessons/<topic>/<lesson>` | a lesson article, including one outside the roadmap |
| `#/lessons/learner.md` | learner profile (distinct from the `learner` topic) |

## Read-only API

The server exposes reads only. `POST`, `PATCH`, and `DELETE` return `405`.

```bash
curl -s 'localhost:7777/api/tree'
curl -s 'localhost:7777/api/doc?path=issues/demo/spec.md'
curl -s 'localhost:7777/api/raw?path=issues/demo/spec.md'
curl -s 'localhost:7777/api/asset?path=issues/demo/flow.svg'
curl -s 'localhost:7777/api/events'          # SSE
```

In workspace mode, `/api/tree` carries the glossary, module files under
`map.moduleFiles`, issues, the Overview `files` tree, and diagnostics. The
`files` tree contains only Markdown: `reference/` is excluded, and directories have `name`, `path`,
`title`, `count`, and `children`; files have `name`, `path`, `title`, and
`mtime`. A file's `title` is the filename, not the document H1. Legacy task
files are plain Markdown in Overview, not part of `issues`.

An excerpt of the workspace response:

```json
{
  "mode": "context",
  "glossary": { "exists": true, "path": "GLOSSARY.md", "headings": ["..."] },
  "map": { "path": "map", "moduleFiles": [
    { "slug": "server/http", "path": "map/server/http.md", "type": "feat", "files": ["src/http.mjs"], "since": "0123456" }
  ] },
  "issues": [
    {
      "slug": "demo",
      "path": "issues/demo",
      "title": "Demo",
      "specPath": "issues/demo/spec.md",
      "specHeadings": ["Demo", "Problem Statement", "Solution", "Scenarios", "Implementation Decisions", "Constraints", "Out of Scope", "Verification"],
      "modulesPath": "issues/demo/modules.md",
      "researchPath": null,
      "status": "pending",
      "statusRaw": "pending",
      "blockedBy": [],
      "blockersValid": true
    }
  ]
}
```

Issue paths are relative to `.context/`. `slug` is the issue folder name, and
`specHeadings` lists the spec's headings. `specPath`, `modulesPath`, and
`researchPath` are `null` when their documents are missing. `status` is one of
`pending`, `in-progress`, `done`, `dropped`, or `unknown`; `statusRaw` exposes
the status text before validation, or `null` if missing. `blockedBy` lists
blocker issue slugs. `blockersValid` distinguishes `Blocked by: None` from a
missing or malformed blocker line; both have an empty `blockedBy` list.

`/api/doc` and `/api/raw` read one Markdown document. `/api/asset` serves
allowlisted local assets (images, PDFs, media) beside a document, confined to
the selected root. In workspace mode the read routes exclude `reference/`.
Document and asset reads reject paths outside the root, including symlink
escapes, and reject oversized files. Lessons serves local SVG diagrams and
raw roadmap JSON through `/api/asset`, not through the Markdown routes.

## Live updates

`/api/events` fires when the watcher sees a file change. The page rescans,
updates the open document and rail, and redraws the issue graph when it is
open. When an existing issue changes to `done`, Leaf flashes and announces it.
Lessons updates its Overview, rail, roadmap, and open article the same way. An
existing lesson moving from `planned` or `skipped` to `done` animates and is
announced; a first load or recovery from malformed JSON does not announce past
completions. No reload, no polling.

## Markdown libraries

`/api/tree` returns `{ mode: "docs", sections: [...] }`. Each top-level folder
is a section; root Markdown files are collected into a section with key `home`
and title `Overview` (so a real `overview/` folder can coexist). Ordering is
deterministic: `README.md` / `index.md`, then other files, then folders, with
natural numeric sorting. Hidden folders and common generated folders are
skipped, and a file opens from the folder you named, not from a parent. Every
section is a plain document tree.

The rail roots the Overview at the library folder and every other section at
its own folder, so Questions starts at `questions/` instead of showing the
parent library.

Relative links between documents become page routes, and relative images and
media load through the asset route. LaTeX math is rendered locally with KaTeX.
`$...$` and `\(...\)` are inline; `$$...$$` and `\[...\]` are display, including
multiline blocks. Code spans and fenced blocks are left literal. The KaTeX
bundle and fonts load only for a document that contains a math delimiter.

## Lessons

The folder you open must be named `.lessons` to start the Lessons view.
A topic is a top-level kebab-case folder. An optional `roadmap.json` is its
single source of lesson status. Articles remain Markdown; loose Markdown in
Lessons is still readable. A canonical article is `<topic>/<slug>/<slug>.md`.

A minimal roadmap looks like this:

```json
{
  "title": "Python iteration",
  "goal": "Write generator pipelines over large inputs",
  "lessons": [
    {
      "slug": "loops",
      "title": "Loops",
      "objective": "Explain the iteration protocol",
      "requires": [],
      "status": "planned"
    }
  ]
}
```

Titles, goal and objectives are nonblank. `lessons` is nonempty, slugs are
unique kebab-case within a topic, and `requires` names only earlier entries.
`planned` derives **Ready** when every prerequisite is `done` or `skipped`,
otherwise **Waiting**. `done` and `skipped` are distinct; a file alone never
changes an entry’s status.

`/api/tree` in Lessons has `ok`, `mode: "lessons"`, `root`, `name`, `learner`,
`topics`, `files`, and `diagnostics`. `learner` is a document summary or `null`;
`files` is a flat array of summaries (`path`, `title`, `mtime`). Each topic has:

| Field | Meaning |
| --- | --- |
| `slug`, `title`, `goal` | Folder slug, roadmap title (otherwise folder-derived), and goal or `null` |
| `roadmapPath` | Root-relative path if present, even when invalid; `null` if absent |
| `progress` | `done`, `skipped`, `total`; total is all planned entries or the count of articles when no roadmap is usable |
| `lessons` | Roadmap order, with `slug`, `title`, `objective`, `requires`, `status`, `state`, and article `path` or `null` |
| `others` | Canonical article summaries with `slug` not listed in a usable roadmap |

`state` is `done`, `skipped`, `ready`, `waiting`, or `unknown`. Invalid JSON,
wrong structure, duplicates, or invalid prerequisites give an error and leave
`lessons` empty; the topic’s articles remain under `others`. Unknown fields,
unknown status, and a `done` entry missing its article give warnings. Unknown
fields are ignored; only an invalid status becomes `unknown`. Warnings do not
make `leaf --check .lessons` fail. The separate roadmap writer’s checker can
reject what Leaf warns about; the viewer stays usable while files are being edited.

### Mode boundaries

The CLI chooses the mode once and hands the exact root to the server. The
server uses that mode’s scanner, read policy, and summary functions with the
shared HTTP, watcher, and lifecycle. The Context and Lessons layouts and the
user’s navigation settings live in `src/lib/config`. The scanners in
`src/lib/scanners` take the mode’s layout as input. The Lessons mode uses the
shared topic scanner (`topics.mjs`) and applies the `lessons` mode label to its
result. The shared `src/lib/roadmap` parser validates JSON and computes lesson
states from the supplied article metadata without reading files.

In the browser, Lessons owns its routes, entries, and topic and lesson views.
The Markdown pipeline, live transport, panel controls, and dependency layout
stay shared. The graph takes ordered nodes and prerequisite edges with explicit
satisfaction; each domain owns what a satisfied edge means. This is composition
of functions, not a viewer class hierarchy or a plugin API.

## Diagnostics

`leaf --check <path>` (or `npm run check` for the workspace) scans once,
prints a summary, and exits 1 when a diagnostic has severity `error`. The page
also shows diagnostics in the rail. A malformed document is a diagnostic, not a
render failure: it still shows what it can.

The workspace startup and `--check` summaries count issues, completed issues
(`done`), and module files. They do not count tasks.

Workspace diagnostics include:

- **Errors:** missing or malformed `Status:` or `Blocked by:` lines in a spec,
  blocker slugs that refer to missing issues, and dependency cycles.
- **Warnings:** missing `spec.md`, missing `modules.md`, and missing spec
  sections. `research.md` is optional.

Module files are checked against the map front-matter format.

## Issue blocker graph

The Issues tab shows one graph for all issues under `.context/issues/`.
Clicking a node opens the issue's spec; its module map and optional research
report have separate routes. The graph and article are two views of the same
work area, so they are not shown together. Every view has an in-page fullscreen
button that fills the browser window; Esc exits.

The `to-issues` skill writes `spec.md` and `modules.md` in each issue folder.
The spec starts with `# <Issue title>`, `Status: pending` for a new issue, and
`Blocked by: None` or a comma-separated list of issue slugs, such as
`Blocked by: session-store-expand, session-api-migrate`. Its required level-two
sections are Problem Statement, Solution, Scenarios, Implementation Decisions,
Constraints, Out of Scope, and Verification. The `implement` skill logs the
commit and checks under Verification before marking the issue `done`.
`modules.md` describes the change set, surrounding dependency chain and
contracts, interface changes, and tests at its `Base:` commit.

Each issue is a node and each `Blocked by:` entry points from blocker to
dependent. Layers run left to right by dependency depth. A `pending` issue is
**Ready** if every blocker is `done` (including when it has no blockers), and
**Waiting** otherwise. A `dropped` issue never satisfies a blocker; neither do
missing issues or issues with unknown status.

## Module files

The Map tab shows the module files under `map/` as a document tree. When a
file opens, Leaf shows its type, `since` commit, and the list of source files
it covers above the Markdown body. The body describes the module's Constraints,
Architecture, and any Violations.
