import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parseArgv, routeArgv, validateOptions } from "../src/cli/args.mjs";
import { lesson, makeLessons, makeWorkspace, SPEC_MD } from "./helpers.mjs";


function route(argv) {
  const parsed = parseArgv(argv);
  return { ...routeArgv(parsed.positionals), options: parsed.options };
}

test("commands are recognized only in the first positional", () => {
  assert.deepEqual(route(["list"]), {
    command: "list", args: [], explicit: true, options: {},
  });
  assert.deepEqual(route(["kill", "12", "34", "--force"]), {
    command: "kill", args: ["12", "34"], explicit: true, options: { force: true },
  });
  assert.deepEqual(route(["config", "order", "features"]), {
    command: "config", args: ["order", "features"], explicit: true, options: {},
  });
  assert.deepEqual(route(["help", "list"]), {
    command: "help", args: ["list"], explicit: true, options: {},
  });
});

test("open is the default command and can open names that look like commands", () => {
  assert.deepEqual(route(["notes"]), {
    command: "open", args: ["notes"], explicit: false, options: {},
  });
  assert.deepEqual(route(["open", "list"]), {
    command: "open", args: ["list"], explicit: true, options: {},
  });
  assert.deepEqual(route(["--", "list"]), {
    command: "open", args: ["list"], explicit: false, options: {},
  });
  assert.deepEqual(route(["open", "--", "kill"]), {
    command: "open", args: ["kill"], explicit: true, options: {},
  });
});

test("options use long names, values, and negated booleans", () => {
  assert.deepEqual(route(["--port=8080", "--no-open", "notes"]).options, {
    port: "8080", open: false,
  });
  assert.deepEqual(route(["list", "--json"]).options, { json: true });
  assert.deepEqual(route(["kill", "--all", "--force"]).options, { all: true, force: true });
  assert.deepEqual(route(["-h"]).options, { help: true });
});

test("malformed options fail clearly", () => {
  assert.throws(() => parseArgv(["--wat"]), /unknown option "--wat"/);
  assert.throws(() => parseArgv(["--port"]), /--port requires a value/);
  assert.throws(() => parseArgv(["--json=yes"]), /--json does not take a value/);
  assert.throws(() => parseArgv(["-x"]), /unknown option "-x"/);
});

test("options are validated per command", () => {
  assert.doesNotThrow(() => validateOptions("open", { port: "8080", open: false, quiet: true }));
  assert.doesNotThrow(() => validateOptions("list", { json: true }));
  assert.doesNotThrow(() => validateOptions("kill", { all: true, force: true }));
  assert.throws(() => validateOptions("list", { port: "8080" }), /not valid for "leaf list"/);
  assert.throws(() => validateOptions("config", { quiet: true }), /not valid for "leaf config"/);
});

test("leaf dispatches help and persists settings through the config command", async (t) => {
  const { root, cleanup } = await makeWorkspace();
  t.after(cleanup);
  const leaf = fileURLToPath(new URL("../src/leaf.mjs", import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [leaf, ...args], {
    cwd: root, encoding: "utf8", timeout: 5000,
    env: { ...process.env, LEAF_CONFIG: path.join(root, "settings.json") },
  });

  const help = run("help", "config");
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /leaf config default <id>/);
  assert.equal(run("config", "--help").stdout, help.stdout);

  const update = run("config", "default", "issues");
  assert.equal(update.status, 0, update.stderr);
  const current = run("config");
  assert.equal(current.status, 0, current.stderr);
  assert.match(current.stdout, /^Default\s+issues$/m);
});

test("leaf --check prints counts and diagnostics and only fails on errors", async (t) => {
  const { root, put, roadmap } = await makeLessons(t);
  const leaf = fileURLToPath(new URL("../src/leaf.mjs", import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [leaf, "--check", ...args], {
    cwd: root, encoding: "utf8", timeout: 5000,
  });
  await put("python/intro/intro.md");
  await roadmap("python", [lesson("intro", "done")]);
  let result = run(".lessons");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 topic · 1 lesson \(1 done, 0 skipped\) · 1 document/);
  assert.match(result.stdout, /no diagnostics/);

  await roadmap("python", [lesson("intro", "surprise"), lesson("missing", "done")]);
  result = run(".lessons");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 diagnostics/);
  assert.match(result.stdout, /warn\s+python\/roadmap\.json: .*status/);
  assert.match(result.stdout, /warn\s+python\/roadmap\.json: .*done, but/);

  await put("python/roadmap.json", "{");
  result = run(".lessons");
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /error\s+python\/roadmap\.json: .*JSON/i);

  const library = run(".lessons/python");
  assert.equal(library.status, 0, library.stderr);
  assert.match(library.stdout, /1 section · 1 document/);
  assert.match(library.stdout, /no diagnostics/);
});

test("leaf --check scans the exact selected folder without marker checks or parent discovery", async (t) => {
  const workspace = await makeWorkspace();
  t.after(workspace.cleanup);
  await mkdir(path.join(workspace.root, "issues")); // the parent used to override .context
  const leaf = fileURLToPath(new URL("../src/leaf.mjs", import.meta.url));
  for (const [relative, expected] of [
    [".", /0 sections · 0 documents/],
    [".context", /1 issue \(0 done\) · 1 module file/],
    [".context/issues", /1 section · 2 documents/],
    [".context/reference/other", /1 section · 1 document/],
  ]) {
    const result = spawnSync(process.execPath, [leaf, "--check", relative], {
      cwd: workspace.root, encoding: "utf8", timeout: 5000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, expected);
  }
});

test("workspace check reports issue completion and fails on a missing blocker", async (t) => {
  const { root, issue, cleanup } = await makeWorkspace();
  t.after(cleanup);
  const leaf = fileURLToPath(new URL("../src/leaf.mjs", import.meta.url));
  const check = () => spawnSync(process.execPath, [leaf, "--check", ".context"], {
    cwd: root, encoding: "utf8", timeout: 5000,
  });
  await writeFile(path.join(issue, "spec.md"), SPEC_MD.replace("Status: pending", "Status: done"));
  const completed = check();
  assert.equal(completed.status, 0, completed.stderr);
  assert.match(completed.stdout, /1 issue \(1 done\)/);

  await writeFile(path.join(issue, "spec.md"), SPEC_MD.replace("Blocked by: None", "Blocked by: absent"));
  const blocked = check();
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stdout, /error\s+issues\/demo\/spec\.md: blocked by "absent"/);
});
