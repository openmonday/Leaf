import { runServer } from "../serve.mjs";
import { resolveTarget } from "./target.mjs";

export async function runOpen(options, args) {
  if (args.length > 1) throw new Error(`expected one path, got ${args.length}`);
  const port = options.port == null ? undefined : Number(options.port);
  if (port !== undefined && (!Number.isInteger(port) || port < 0 || port > 65535)) {
    throw new Error(`invalid port "${options.port}"`);
  }
  const target = await resolveTarget(args[0]);
  return runServer(target, { ...options, port, open: options.open ?? target.file });
}
