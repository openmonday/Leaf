import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { listServers, stopServer } from "../src/lib/servers.mjs";
import { lesson, makeLessons, makeWorkspace } from "./helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVE = path.join(HERE, "..", "src", "serve.mjs");
const LEAF = path.join(HERE, "..", "src", "leaf.mjs");

async function waitFor(read, timeout = 5000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting for value");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function run(args, env) {
  const child = spawn(process.execPath, [LEAF, ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  const [code] = await once(child, "close");
  return { code, stdout };
}

test("leaf list and leaf kill see a running server", async (t) => {
  const workspace = await makeWorkspace();
  const state = await mkdtemp(path.join(os.tmpdir(), "leaf-state-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  t.after(workspace.cleanup);

  const env = { ...process.env, LEAF_STATE_DIR: state };
  const server = spawn(process.execPath, [SERVE, "--root", workspace.ws, "--port", "0", "--quiet"], {
    env,
    stdio: ["ignore", "ignore", "pipe"],
  });
  t.after(() => server.kill("SIGKILL"));

  const [record] = await waitFor(async () => {
    const servers = await listServers(env);
    return servers.length ? servers : null;
  });
  assert.equal(record.mode, "context");
  assert.equal(record.root, workspace.ws);

  const listed = await run(["list", "--json"], env);
  assert.equal(listed.code, 0);
  assert.deepEqual(JSON.parse(listed.stdout), [record]);

  const exited = once(server, "exit");
  const killed = await run(["kill", String(record.pid)], env);
  assert.equal(killed.code, 0);
  assert.match(killed.stdout, new RegExp(`stopped ${record.pid}`));
  await exited;
  assert.deepEqual(await listServers(env), []);
});

test("leaf starts, reports, and refreshes a Lessons server", { timeout: 8000 }, async (t) => {
  const cancel = new AbortController();
  let env;
  let launcher;
  t.after(async () => {
    cancel.abort();
    if (env) for (const record of await listServers(env)) await stopServer(record, { env });
    launcher?.kill();
  });
  const fixture = await makeLessons(t);
  env = { ...process.env, LEAF_STATE_DIR: path.join(fixture.root, "state") };
  await fixture.put("python/intro/intro.md");
  await fixture.roadmap("python", [lesson("intro")]);
  launcher = spawn(process.execPath, [LEAF, ".lessons/python/intro", "--port", "0", "--no-open"], {
    cwd: fixture.root, env, stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let stderr = "";
  launcher.stdout.setEncoding("utf8");
  launcher.stderr.setEncoding("utf8");
  launcher.stdout.on("data", (chunk) => { output += chunk; });
  launcher.stderr.on("data", (chunk) => { stderr += chunk; });

  const [record] = await waitFor(async () => {
    const servers = await listServers(env);
    return servers.length ? servers : null;
  });
  assert.equal(record.mode, "lessons");
  assert.equal(record.root, await realpath(fixture.lessonsRoot));
  assert.match(record.url, /#\/lessons\/python\/intro$/);
  await waitFor(() => output.includes("1 topic · 1 lesson"));
  assert.match(output, /● python\/intro\/intro\.md  opened/);

  const base = new URL(record.url).origin;
  const events = await fetch(`${base}/api/events`, { signal: cancel.signal });
  const reader = events.body.getReader();
  const decoder = new TextDecoder();
  assert.match(decoder.decode((await reader.read()).value), /"type":"ready"/);
  await fixture.roadmap("python", [lesson("intro", "done")]);
  if (/watch recursively is unavailable/.test(stderr)) {
    t.diagnostic("recursive fs.watch is not supported by this Node/platform");
  } else {
    assert.match(decoder.decode((await reader.read()).value), /"type":"change"/);
  }
  const tree = await (await fetch(`${base}/api/tree`)).json();
  assert.equal(tree.topics[0].lessons[0].status, "done");
});
