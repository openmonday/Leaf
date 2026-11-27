#!/usr/bin/env node
/* leaf page server — a live, read-only view of Context, Lessons, or a
 * Markdown library. File changes broadcast over SSE. */
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTEXT_DIR, findWorkspace, isContextDir } from "./lib/context/workspace.mjs";
import { parseArgs } from "./server/args.mjs";
import { createBroadcaster } from "./server/events.mjs";
import { createRequestHandler } from "./server/http.mjs";
import { selectServerMode } from "./server/mode.mjs";
import { formatFileList } from "./server/report.mjs";
import { registerServer, unregisterServerSync } from "./lib/servers.mjs";
import { watchWorkspace } from "./server/watcher.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(HERE, "..", "public");

/** Accept either the project root or the `.context` directory itself. */
async function rootWorkspace(dir) {
  return await isContextDir(dir) ? dir : path.join(dir, CONTEXT_DIR);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const mode = opts.lessons ? "lessons" : opts.docs ? "docs" : "context";
  const root = mode === "lessons" ? await fs.realpath(opts.lessons)
    : mode === "docs" ? path.resolve(opts.docs)
    : opts.root ? await rootWorkspace(path.resolve(opts.root)) : await findWorkspace(process.cwd());

  if (!root) {
    console.error("leaf: no .context directory found. Run /setup-context first, or pass --root, --docs, or --lessons.");
    process.exit(1);
  }

  const policy = selectServerMode(mode, root);
  if (opts.check) {
    const tree = await policy.scan();
    const report = policy.report(tree);
    console.log(`leaf  ${root}`);
    console.log(`  ${policy.counts(report)}`);
    if (report.diagnostics) {
      console.log(`  ${report.diagnostics} diagnostics:`);
      for (const d of tree.diagnostics) console.log(`    ${d.severity}  ${d.path}: ${d.message}`);
    } else {
      console.log("  no diagnostics");
    }
    process.exitCode = report.errors ? 1 : 0;
    return;
  }

  const clients = new Set();
  const broadcast = createBroadcaster(clients);
  const watcher = watchWorkspace(root, broadcast);
  const handler = createRequestHandler({ policy, publicDir: PUBLIC, clients });

  const server = http.createServer(handler);
  const listen = (port, attempts = 8) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener("listening", onListen);
        if (err.code === "EADDRINUSE" && attempts > 0) resolve(listen(port + 1, attempts - 1));
        else reject(err);
      };
      const onListen = () => {
        server.removeListener("error", onError);
        resolve(server.address().port);
      };
      server.once("error", onError);
      server.once("listening", onListen);
      server.listen(port, opts.host);
    });

  let port;
  try {
    port = await listen(opts.port);
  } catch (err) {
    console.error(`leaf page: cannot listen — ${err.message}`);
    process.exit(1);
  }

  const urlBase = `http://${opts.host === "0.0.0.0" ? "localhost" : opts.host}:${port}`;
  const url = `${urlBase}${opts.hash || ""}`;

  try {
    await registerServer({
      pid: process.pid,
      port,
      host: opts.host,
      mode,
      root,
      url,
      startedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (!opts.quiet) console.error(`leaf page: cannot record running server — ${err.message}`);
  }

  if (!opts.quiet) {
    const tree = await policy.scan();
    const report = policy.report(tree);
    console.log(`leaf  ${url}  (live)`);
    console.log(`  ${root}`);
    console.log();
    console.log(formatFileList(tree, opts.hash));
    console.log();
    console.log(`  ${policy.counts(report)}`);
    if (report.diagnostics) console.log(`  ${report.diagnostics} diagnostics — ${policy.checkHint}`);
  }

  if (opts.open) {
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
    import("node:child_process").then(({ exec }) => exec(`${cmd} ${url}`));
  }

  const forget = () => unregisterServerSync(process.pid);
  process.once("exit", forget);

  const shutdown = () => {
    forget();
    watcher?.close();
    for (const res of clients) { try { res.end(); } catch { /* closed */ } }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(`leaf page: ${err?.stack || err}`);
  process.exit(1);
});
