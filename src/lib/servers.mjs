/* Per-user registry of running Leaf servers.
 *
 * Each server writes a small JSON file after it starts listening and removes
 * it on the way out. `leaf list` and `leaf kill` read these files and prune
 * entries whose process is gone. The HTTP server does not depend on them.
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function stateDir(env = process.env) {
  if (env.LEAF_STATE_DIR) return path.resolve(env.LEAF_STATE_DIR);
  const base = env.XDG_STATE_HOME
    ? path.resolve(env.XDG_STATE_HOME)
    : path.join(os.homedir(), ".local", "state");
  return path.join(base, "leaf");
}

export function serverDir(env = process.env) {
  return path.join(stateDir(env), "servers");
}

export function serverFile(pid, env = process.env) {
  return path.join(serverDir(env), `${pid}.json`);
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

function validEntry(entry) {
  return Boolean(
    entry
    && Number.isInteger(entry.pid)
    && entry.pid > 0
    && Number.isInteger(entry.port)
    && entry.port > 0
    && typeof entry.host === "string"
    && ["context", "docs", "lessons"].includes(entry.mode)
    && typeof entry.root === "string"
    && typeof entry.url === "string"
    && typeof entry.startedAt === "string",
  );
}

/** Register a listening server. The write is atomic so list never sees half a file. */
export async function registerServer(entry, env = process.env) {
  const dir = serverDir(env);
  await fsp.mkdir(dir, { recursive: true });
  const file = serverFile(entry.pid, env);
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, `${JSON.stringify(entry, null, 2)}\n`);
  await fsp.rename(temp, file);
  return file;
}

export async function unregisterServer(pid, env = process.env) {
  await fsp.rm(serverFile(pid, env), { force: true });
}

export function unregisterServerSync(pid, env = process.env) {
  try {
    fs.rmSync(serverFile(pid, env), { force: true });
  } catch {
    /* The exit path must not throw. */
  }
}

/** Live servers, oldest first. Stale or malformed entries are removed. */
export async function listServers(env = process.env) {
  const dir = serverDir(env);
  let names;
  try {
    names = await fsp.readdir(dir);
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }

  const entries = await Promise.all(names.map(async (name) => {
    if (!/^\d+\.json$/.test(name)) return null;
    const file = path.join(dir, name);
    let entry;
    try {
      entry = JSON.parse(await fsp.readFile(file, "utf8"));
    } catch {
      await fsp.rm(file, { force: true });
      return null;
    }
    if (!validEntry(entry) || String(entry.pid) !== name.slice(0, -5) || !isProcessAlive(entry.pid)) {
      await fsp.rm(file, { force: true });
      return null;
    }
    return entry;
  }));

  return entries
    .filter(Boolean)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.pid - b.pid);
}

/** Signal one server and remove its entry. */
export async function stopServer(entry, { force = false, env = process.env } = {}) {
  try {
    process.kill(entry.pid, force ? "SIGKILL" : "SIGTERM");
  } catch (err) {
    if (err?.code !== "ESRCH") throw err;
  }
  await unregisterServer(entry.pid, env);
  return entry;
}
