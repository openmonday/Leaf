/* Serve a resolved target. File changes broadcast over SSE. */
import http from "node:http";
import { fileURLToPath } from "node:url";
import { createBroadcaster } from "./server/events.mjs";
import { createRequestHandler } from "./server/http.mjs";
import { selectServerMode } from "./server/mode.mjs";
import { formatFileList } from "./server/report.mjs";
import { registerServer, unregisterServerSync } from "./lib/servers.mjs";
import { watchWorkspace } from "./server/watcher.mjs";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));

export async function runServer({ mode, root, route }, {
  check, port = 7777, host = "127.0.0.1", open, quiet,
}) {
  const policy = selectServerMode(mode, root);
  if (check) {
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
  const listen = (candidate, attempts = 8) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener("listening", onListen);
        if (err.code === "EADDRINUSE" && attempts > 0) resolve(listen(candidate + 1, attempts - 1));
        else reject(err);
      };
      const onListen = () => {
        server.removeListener("error", onError);
        resolve(server.address().port);
      };
      server.once("error", onError);
      server.once("listening", onListen);
      server.listen(candidate, host);
    });

  let boundPort;
  try {
    boundPort = await listen(port);
  } catch (err) {
    watcher?.close();
    throw new Error(`cannot listen — ${err.message}`);
  }

  const urlBase = `http://${host === "0.0.0.0" ? "localhost" : host}:${boundPort}`;
  const url = `${urlBase}${route || ""}`;

  try {
    await registerServer({
      pid: process.pid,
      port: boundPort,
      host,
      mode,
      root,
      url,
      startedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (!quiet) console.error(`leaf page: cannot register running server — ${err.message}`);
  }

  if (!quiet) {
    const tree = await policy.scan();
    const report = policy.report(tree);
    console.log(`leaf  ${url}  (live)`);
    console.log(`  ${root}`);
    console.log();
    console.log(formatFileList(tree, route));
    console.log();
    console.log(`  ${policy.counts(report)}`);
    if (report.diagnostics) console.log(`  ${report.diagnostics} diagnostics — leaf --check <path>`);
  }

  if (open) {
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
