/* Serve a resolved target. File changes broadcast over SSE. */
import http from "node:http";
import { fileURLToPath } from "node:url";
import { createBroadcaster } from "./server/events.mjs";
import { createRequestHandler } from "./server/http.mjs";
import { BRAND } from "./brand.mjs";
import { scanWorkspace } from "./core/workspace.mjs";
import { readAsset, readMarkdown } from "./core/read.mjs";
import { formatFileList, report, summaryLines } from "./server/report.mjs";
import { registerServer, unregisterServerSync } from "./server/registry.mjs";
import { watchWorkspace } from "./server/watcher.mjs";

const PUBLIC = fileURLToPath(new URL("../public", import.meta.url));

export async function runServer({ root, route }, {
  check, port = 7777, host = "127.0.0.1", open, quiet,
}) {
  const source = {
    scan: () => scanWorkspace(root),
    doc: (rel) => readMarkdown(root, rel),
    asset: (rel) => readAsset(root, rel),
  };
  if (check) {
    const model = await source.scan();
    const result = report(model);
    console.log(`${BRAND.name}  ${root}`);
    for (const line of summaryLines(model)) console.log(`  ${line}`);
    if (result.diagnostics) {
      console.log(`  ${result.diagnostics} diagnostics:`);
      for (const d of model.diagnostics) console.log(`    ${d.severity}  ${d.path}: ${d.message}`);
    } else {
      console.log("  no diagnostics");
    }
    process.exitCode = result.errors ? 1 : 0;
    return;
  }

  const clients = new Set();
  const broadcast = createBroadcaster(clients);
  const watcher = watchWorkspace(root, broadcast);
  const handler = createRequestHandler({ source, publicDir: PUBLIC, clients });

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
      root,
      url,
      startedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (!quiet) console.error(`${BRAND.name}: cannot register running server — ${err.message}`);
  }

  if (!quiet) {
    const model = await source.scan();
    const result = report(model);
    console.log(`${BRAND.name}  ${url}  (live)`);
    console.log(`  ${root}`);
    console.log();
    console.log(formatFileList(model, route));
    console.log();
    for (const line of summaryLines(model)) console.log(`  ${line}`);
    if (result.diagnostics) console.log(`  ${result.diagnostics} diagnostics — ${BRAND.name} --check <path>`);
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
