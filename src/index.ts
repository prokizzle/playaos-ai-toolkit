import { orgCommand } from "./commands/org.js";
import { membersCommand } from "./commands/members.js";
import { applicationsCommand } from "./commands/applications.js";
import { duesCommand } from "./commands/dues.js";
import { shiftsCommand } from "./commands/shifts.js";
import { usageError } from "./lib/output.js";

const USAGE = `
playaos <command> [subcommand] [flags]

Commands:
  org get
  members list [--status <s>] [--role <r>]
  members get <id>
  applications list [--status <s>] [--year <y>]
  dues list [--user <id>] [--year <y>] [--status <paymentStatus>]
  shifts list [--year <y>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open]

Output is JSON: { "ok": true, "data": ... } on success (stdout);
{ "ok": false, "error": { "code", "message", "status" } } on failure (stderr).

Auth:
  PLAYAOS_API_KEY=pk_live_*    (from https://playaos.app/developer)
  PLAYAOS_API_URL=https://...  (default https://api.playaos.app)

Note: 'dues --status' and 'shifts --open' filter client-side (PLA-777/778);
list pagination is not yet available (PLA-779).
`.trim();

export async function route(args: string[]): Promise<void> {
  const [cmd, ...rest] = args;
  switch (cmd) {
    case "org":
      return orgCommand(rest);
    case "members":
      return membersCommand(rest);
    case "applications":
      return applicationsCommand(rest);
    case "dues":
      return duesCommand(rest);
    case "shifts":
      return shiftsCommand(rest);
    case "help":
    case "--help":
    case "-h":
      process.stdout.write(USAGE + "\n");
      return;
    default:
      usageError(cmd ? `Unknown command: ${cmd}\n\n${USAGE}` : `No command provided.\n\n${USAGE}`);
  }
}

// Run as the CLI entrypoint. Guarded so importing `route` in tests does not fire
// the CLI against the test runner's argv (ESM hoists the test's import above its
// process stub). die()/usageError() already print and set the exit code.
if (!process.env.VITEST) {
  route(process.argv.slice(2)).catch(() => {});
}
