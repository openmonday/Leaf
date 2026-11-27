import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveTarget } from "./target.mjs";

export async function runOpen(options, args) {
  if (args.length > 1) throw new Error(`expected one path, got ${args.length}`);
  const target = args[0];

  const resolved = await resolveTarget(target ?? ".");
  const childArgs = [fileURLToPath(new URL("../serve.mjs", import.meta.url))];
  const rootFlag = { context: "--root", docs: "--docs", lessons: "--lessons" }[resolved.mode];
  childArgs.push(rootFlag, resolved.root);
  if (options.check) childArgs.push("--check");
  if (resolved.route) childArgs.push("--hash", resolved.route);
  if (options.port) childArgs.push("--port", String(options.port));
  if (options.host) childArgs.push("--host", options.host);
  if (options.quiet) childArgs.push("--quiet");
  if (!options.check && (options.open ?? resolved.file)) childArgs.push("--open");

  const child = spawn(process.execPath, childArgs, { stdio: "inherit" });
  child.on("exit", (code, signal) => process.exit(signal ? 130 : code ?? 0));
}
