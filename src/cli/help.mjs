import { BRAND } from "../brand.mjs";

const n = BRAND.name;

const HELP = `${n} — ${BRAND.tagline}

Usage:
  ${n} [open] [path] [options]
  ${n} list [--json]
  ${n} kill (--all | <pid>...) [--force]
  ${n} help [command]

Open a folder (default: the current one) or a Markdown file in a live page.
Every folder is a Markdown library. On top of that, ${n} recognizes plans
(JSON lists of units), issues (spec.md with Status/Blocked by), and modules
(interface.md) by what the files contain, wherever they live and whatever the
folders are called, and adds a view for each. With a file, the browser opens
that document.

Commands:
  open [path]        Open a path (the default command)
  list               List running ${n} servers
  kill               Stop running ${n} servers by PID
  help [command]     Show this help, or help for one command

Open options:
  --port <n>         Port to listen on (default 7777, falls forward)
  --host <addr>      Bind address (default 127.0.0.1)
  --open             Open the browser (default when path is a file)
  --no-open          Keep the browser closed
  --quiet            Suppress the startup report
  --check            Scan once, report diagnostics, and exit 1 on errors
  -h, --help         Show this help

A command name is always a command. To open a folder with the same name, use
the open command or the option terminator:

  ${n} open list
  ${n} -- list`;

const COMMAND_HELP = {
  open: HELP,
  list: `Usage:
  ${n} list [--json]

List every running ${n} server owned by the current user.

Options:
  --json         Print machine-readable JSON
  -h, --help     Show this help`,
  kill: `Usage:
  ${n} kill (--all | <pid>...) [--force]

Stop running ${n} servers. Pass one or more PIDs from \`${n} list\`, or use
--all to stop every server. SIGTERM is sent by default.

Options:
  --all          Stop every running ${n} server
  --force        Send SIGKILL instead of SIGTERM
  -h, --help     Show this help`,
  help: `Usage:
  ${n} help [command]

Show general help, or help for one command: open, list, or kill.`,
};

export function printHelp(topic) {
  process.stdout.write(`${COMMAND_HELP[topic] || HELP}\n`);
}

export function runHelp(args) {
  if (args.length > 1) throw new Error("help takes at most one command");
  const topic = args[0];
  if (topic && !COMMAND_HELP[topic]) throw new Error(`unknown command "${topic}"`);
  printHelp(topic);
}
