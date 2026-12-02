import os from "node:os";
import path from "node:path";
import { BRAND } from "../brand.mjs";
import { listServers, stopServer } from "../server/registry.mjs";

function displayPath(value) {
  const home = os.homedir();
  if (value === home) return "~";
  if (value.startsWith(`${home}${path.sep}`)) return `~${value.slice(home.length)}`;
  return value;
}

function formatTable(headers, rows) {
  const widths = headers.map((header, i) => Math.max(
    header.length,
    ...rows.map((row) => row[i].length),
  ));
  return [headers, ...rows]
    .map((row) => row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i]))).join("  "))
    .join("\n");
}

export async function runList(options) {
  const servers = await listServers();

  if (options.json) {
    process.stdout.write(`${JSON.stringify(servers, null, 2)}\n`);
    return;
  }
  if (!servers.length) {
    process.stdout.write(`${BRAND.name}: no running servers\n`);
    return;
  }

  const rows = servers.map((server) => [
    String(server.pid),
    String(server.port),
    server.url,
    displayPath(server.root),
  ]);
  console.log(formatTable(["PID", "PORT", "URL", "TARGET"], rows));
}

function parsePid(value) {
  const pid = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(pid) || pid <= 0) {
    throw new Error(`invalid PID "${value}"`);
  }
  return pid;
}

export async function runKill(options, args) {
  if (options.all && args.length) throw new Error("kill accepts either --all or one or more PIDs, not both");
  if (!options.all && !args.length) throw new Error("kill needs one or more PIDs, or --all");

  const servers = await listServers();
  let targets;
  if (options.all) {
    targets = servers;
  } else {
    const pids = [...new Set(args.map(parsePid))];
    const byPid = new Map(servers.map((server) => [server.pid, server]));
    const missing = pids.filter((pid) => !byPid.has(pid));
    if (missing.length) {
      throw new Error(`no running ${BRAND.name} server with PID ${missing.join(", ")}; run "${BRAND.name} list"`);
    }
    targets = pids.map((pid) => byPid.get(pid));
  }

  if (!targets.length) {
    process.stdout.write(`${BRAND.name}: no running servers\n`);
    return;
  }

  for (const server of targets) {
    await stopServer(server, { force: Boolean(options.force) });
    process.stdout.write(`${BRAND.name}: stopped ${server.pid} (${server.url})\n`);
  }
}
