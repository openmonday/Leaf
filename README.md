# leaf

A live, read-only viewer for a `.context` engineering workspace, a `.lessons`
learning collection, or any folder of Markdown. Edit the source files and the
page follows. No dependencies, no build step:
Node 18+ and plain HTML, CSS, and JavaScript. Markdown is rendered with vendored
marked, highlighted with a vendored highlight.js build, and LaTeX math is
rendered with vendored KaTeX that loads only when a document contains math.
Everything stays local.

```bash
npm start        # serve your local workspace at http://127.0.0.1:7777
npm run check    # scan once, print diagnostics, exit 1 on errors
npm test         # run the test suite
./scripts/setup-cli.sh  # link, verify, and install the `leaf` command
```

## Open something

```bash
leaf                                    # current folder
leaf ~/notes                            # a Markdown library
leaf .context                           # a workspace
leaf .lessons                           # Lessons overview; pick a topic in the browser
leaf .lessons/python                    # Python files as a regular Markdown library
leaf .context/issues/demo/spec.md       # open this file in a Markdown library
leaf open list                           # a folder literally named "list"
leaf -- list                             # same, using the option terminator
```

The first word is a command. `open` is the default, so a bare path does not
need it. A command name always wins over a folder with the same name; use
`leaf open <path>` or put `--` before the path to open the folder itself.

On startup, leaf lists every Markdown file it detected in the target and marks
the document it opened. The list uses the same `●` / `○` treatment as the
skills manager: filled means opened, hollow means available.

`leaf` chooses the view from the name of the folder you open. Only `.context`
and `.lessons` are special, even if they're empty. Leaf doesn't search parent
folders or look for special folders inside the target. Opening any other folder,
or any Markdown file, uses the Markdown library, even if the path is inside
`.context` or `.lessons`. A file opens in a library rooted at its containing
folder. With a file the browser opens automatically; pass `--no-open` to keep
it closed. `--check` scans the same target without starting a server.

By default, workspaces open on **Overview**, a Markdown file tree rooted at
`.context/`: `GLOSSARY.md`, `AGENTS.md`, `issues/`, `map/`, and anything else
Markdown. The **Glossary**, **Map**, and **Issues** tabs keep their focused
views. **Glossary** shows `GLOSSARY.md`. **Map** groups module files by folder
and shows each file’s type, `since` commit, and the source files it covers.
**Issues** opens a blocker graph for the whole workspace. Select an issue to
read its spec, module map, or optional research report. Old task files are
still readable as plain Markdown in Overview; they aren't graph nodes.

The workspace view excludes `reference/`, which holds checkouts of other
projects. Edits made by you or an agent appear live over server-sent events.
Every view can fill the browser window with in-page fullscreen. The round
button at the top right cycles auto, light, and dark; auto follows the operating
system.

## Issue blocker graph

The `to-issues` skill writes one folder per issue under `.context/issues/`.
`spec.md` describes what changes and why, and `modules.md` lists the change
set and surrounding module contracts at a specific commit. A `research.md`
report is optional. The spec starts with an issue title and two lines:

```markdown
# Migrate session reads

Status: pending
Blocked by: session-store-expand, session-api-migrate
```

`Blocked by:` lists issue folder names separated by commas, or `None` if there
are no blockers. The graph draws arrows from blockers to the issues that depend
on them. A `pending` issue is **Ready** only when every blocker is `done` (or
there are none); otherwise it is **Waiting**. A `dropped` issue never satisfies
a dependency. The other statuses are `in-progress` and `done`. When an existing
issue changes to `done` while the page is open, Leaf flashes and announces it.

Missing specs, module maps, or spec sections are warnings. Missing or malformed
`Status:` or `Blocked by:` lines, references to missing issues, and dependency
cycles are errors. Diagnostics don't blank the page. The workspace CLI summary
counts issues, completed issues, and module files, not tasks.

## Lessons

```bash
leaf .lessons                          # progress and what’s ready to learn
leaf --check .lessons                  # counts and diagnostics; 1 on errors
```

Leaf reads topics from `.lessons/<topic>/`. A lesson article lives at
`<topic>/<lesson>/<lesson>.md`; the optional `learner.md` at the root describes
what you know across topics. Each topic can have a `roadmap.json` written by
the `roadmap` skill. The Overview shows progress and up to three ready lessons.
A topic with a valid roadmap opens the same dependency graph used by Issues.
A node opens its article if one exists, or shows its objective if it doesn't.
On phones the graph becomes an indented list.

`planned` lessons are **Ready** when their prerequisites are `done` or
`skipped`, and **Waiting** otherwise. Skipped lessons remain on the roadmap
and are counted separately from done or remaining lessons. The article strip
shows where a lesson sits in the roadmap and links to readable neighbors and
prerequisites. Topics without a usable roadmap still show their lesson files.
When an existing lesson is marked done on disk, the view updates in place and
announces it. Leaf never writes the roadmap or changes a status.

Open `.lessons` itself and select a topic or article in the browser to see its
roadmap context. Lessons is not a tab inside the `.context` workspace.

## Module files

A module file lives anywhere under `map/`, for example `map/payments/retry.md`.
It starts with the limited front matter the `draw-map` skill writes:

```markdown
---
type: feat
files:
  - src/payments/
since: abc123f
---
```

The page shows the type, the `since` commit, and the covered files above the
Markdown body. The rail uses the filename, not the document title. The body
renders like any other document, so Constraints, Architecture, and Violations
stay readable and linkable.

## Running servers

Every server adds an entry to the local registry when it starts listening and
removes it on exit. `leaf list` prunes stale entries and prints the PID, port,
mode, URL, and target. `leaf kill` stops the servers you name by PID:

```bash
leaf list                                # human-readable table
leaf list --json                         # machine-readable server list
leaf kill 48213                          # stop one server with SIGTERM
leaf kill 48213 48214                    # stop several servers
leaf kill --all                          # stop every running leaf server
leaf kill --force 48213                  # SIGKILL instead of SIGTERM
```

Registry files live under `$XDG_STATE_HOME/leaf/servers` (by default
`~/.local/state/leaf/servers`). `LEAF_STATE_DIR` overrides the state directory.
Only servers started by the current user are visible.

## Settings

Settings for the `.context` workspace's top tabs are global (stored once per
user, not per project) and changed with `leaf config`:

```bash
leaf config                              # show settings and the file path
leaf config order issues map glossary
leaf config default issues
leaf config hide map
leaf config unhide map
leaf config reset
```

`order` sets the top-tab order, `default` picks the tab that opens when you name
no document, and `hide` removes a tab from the top bar (the path still works).
**Overview** is always the first workspace tab and is not configurable; the
sections are `glossary`, `map`, and `issues`. The old names `context`,
`architecture`, and `features` are accepted as aliases. Reload an open page to
apply a change. Set `LEAF_CONFIG` to use another file, or `XDG_CONFIG_HOME` to
move the default `~/.config/leaf/config.json`.

## Markdown libraries

Any folder of Markdown opens the same way:

```bash
leaf ~/notes
leaf ~/notes/guides/install.md
```

Every top-level folder becomes a tab and section; root-level Markdown files go
in an **Overview** tab. **Overview** shows the whole library tree rooted at the
folder you opened: root files first, then every top-level folder and its
contents. Any other tab treats its folder as the tree root, the way an IDE
opens a subfolder: **Questions** starts at `questions/`, and **Architecture**
starts at `architecture/`. The parent folder is not shown.
Tabs still jump to a section and its first document. Folders render as nested
nodes, and `README.md` / `index.md` sort before other files (numbers sort
naturally).
Labels are display-only and uppercased in CSS; folder names never change on
disk. Folders show their real names, so `architecture/` does not become
Architecture. Hairline connectors join each folder to its contents, and the
line leading to the open document, like the folder icons along that branch, is
clay. Tree labels stay on one line and ellipsize when long; navigating to a
nested document opens its folder branch automatically. Folder rows use mono
type with a trailing `/` and a document count; a collapsed folder ends in `/ …`.
Files show their real filenames, never the Markdown H1; the open document gets
a clay label wash, and every filename underlines on hover. The rail heading
shows the current section name. Fenced code blocks are
highlighted locally by language (language-less blocks fall back to detection
when confident). Relative Markdown links become in-page links, and local
images, PDFs, and media load through a path-confined asset route. The URL
keeps the open document, e.g. `#/docs/guides/install.md`, so it can be
bookmarked.

LaTeX math works in every Markdown view. Use `$...$` or `\(...\)` for inline
math and `$$...$$` or `\[...\]` on their own lines for display math.
Formulas inside code spans and fenced blocks stay literal, and KaTeX loads
lazily on the first document that needs it.

All modes bind to `127.0.0.1` and have no authentication. Do not expose
them with `--host 0.0.0.0` on an untrusted network.

## Layout

```text
.
├── .context/               local workspace (not included in the repository)
├── src/
│   ├── leaf.mjs            CLI entry and command dispatch
│   ├── serve.mjs           HTTP startup and server lifecycle
│   ├── cli/                command handlers, arguments, target resolution
│   ├── server/             read routes, SSE, static assets, watcher, reporting
│   └── lib/
│       ├── config/         Context and Lessons layouts, user navigation settings
│       ├── scanners/       Markdown library, Lessons, and workspace navigation models
│       ├── roadmap/        shared roadmap parsing and validation
│       └── documents/      shared Markdown helpers, file discovery, safe reads
├── public/
│   ├── app.js              browser entry and application wiring
│   ├── js/                 shared page state, navigation, rendering, live updates
│   │   ├── routing/        document entries, hash routes, path encoding
│   │   ├── article/        article view, Markdown rendering, math
│   │   ├── rail/           navigation trees and diagnostics
│   │   ├── graph/          shared dependency layout and rendering
│   │   ├── context/        issue states and graph adapter
│   │   └── lessons/        Lessons routes, views, progress, and graph adapter
│   └── styles/             styles loaded by the shell
├── scripts/setup-cli.sh    link and verify the global `leaf` command
├── tools/shot.mjs          headless screenshot helper
├── docs/                   API reference, design brief, reference images
└── test/                   node:test fixtures and tests
```

The selected mode supplies the server’s scanner and read policy; the shell and
HTTP routes are shared. The library scanner and Context Overview share a
Markdown tree walker but keep their own filters and diagnostics. In the browser,
Context issues and Lessons roadmaps supply nodes and edges to the same renderer.

Third-party notices: marked is MIT-licensed; highlight.js is BSD-3-Clause
(see `public/highlight.LICENSE.txt`); KaTeX is MIT-licensed (see
`public/katex.LICENSE.txt`).

See [`docs/API.md`](docs/API.md) for the command, modes, read-only HTTP API,
and hash routes.
