import { SECTIONS } from "../lib/config.mjs";

const HELP = `Usage:
  leaf [open] [path] [options]
  leaf list [--json]
  leaf kill (--all | <pid>...) [--force]
  leaf config [command]
  leaf help [command]

Open a Markdown file or folder in the live page. Target .lessons or a path
inside it to see Lessons. The workspace root and its .context files and folders
open the workspace view. Other Markdown files and folders, including explicit
reference checkouts, open as libraries. With a file, the browser opens that
document.

Commands:
  open [path]        Open a path (the default command)
  list               List running leaf servers
  kill               Stop running leaf servers by PID
  config             Show or change workspace settings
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

  leaf open list
  leaf -- list

Settings (workspace tabs; global, stored once per user; reload open pages to apply):
Overview is always the first workspace tab. These settings apply to
glossary, map, and issues.
  leaf config                    show current settings
  leaf config order <id...>      reorder the top tabs
  leaf config default <id>       tab to open when no document is given
  leaf config hide <id>          hide a top tab
  leaf config unhide <id>        show a hidden tab
  leaf config reset              restore the defaults

  Sections: ${SECTIONS.join(", ")}`;

const COMMAND_HELP = {
  open: HELP,
  list: `Usage:
  leaf list [--json]

List every running leaf server owned by the current user.

Options:
  --json         Print machine-readable JSON
  -h, --help     Show this help`,
  kill: `Usage:
  leaf kill (--all | <pid>...) [--force]

Stop running leaf servers. Pass one or more PIDs from \`leaf list\`, or use
--all to stop every server. SIGTERM is sent by default.

Options:
  --all          Stop every running leaf server
  --force        Send SIGKILL instead of SIGTERM
  -h, --help     Show this help`,
  config: `Usage:
  leaf config                    show current settings
  leaf config order <id...>      reorder the top tabs
  leaf config default <id>       tab to open when no document is given
  leaf config hide <id>          hide a top tab
  leaf config unhide <id>        show a hidden tab
  leaf config reset              restore the defaults

Overview is always the first workspace tab.
Sections: ${SECTIONS.join(", ")}`,
  help: `Usage:
  leaf help [command]

Show general help, or help for one command: open, list, kill, or config.`,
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
