import { orgCommand } from "./commands/org.js";
import { membersCommand } from "./commands/members.js";
import { applicationsCommand } from "./commands/applications.js";
import { duesCommand } from "./commands/dues.js";
import { shiftsCommand } from "./commands/shifts.js";
import { eventsCommand } from "./commands/events.js";
import { artCommand } from "./commands/art.js";
import { packingCommand } from "./commands/packing.js";
import { directoryCommand } from "./commands/directory.js";
import { marketplaceCommand } from "./commands/marketplace.js";
import { setupCommand } from "./commands/setup.js";
import { authCommand } from "./commands/auth.js";
import { reportsCommand } from "./commands/reports.js";
import { commitmentsCommand } from "./commands/commitments.js";
import { waiversCommand } from "./commands/waivers.js";
import { paymentsCommand } from "./commands/payments.js";
import { usageError } from "./lib/output.js";

const USAGE = `
playaos <command> [subcommand] [flags]

Setup:
  setup [--open]        print org + personal key-creation URLs and the tier table
  auth test             validate configured key(s), report tier + scope

Camp commands (require PLAYAOS_API_KEY):
  org get
  members list [--status <s>] [--role <r>] [--cursor <c>] [--limit <n>]
  members get <id>
  applications list [--status <s>] [--year <y>] [--cursor <c>] [--limit <n>]
  dues list [--user <id>] [--year <y>] [--status <unpaid|partial|paid>] [--cursor <c>] [--limit <n>]
  shifts list [--year <y>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open] [--cursor <c>] [--limit <n>]
  reports summary [--year <y>]     dues/shifts/applications rollup (paginates internally)
  commitments list
  waivers active
  waivers status --application <id>
  waivers signed-pdf <signatureId> [--application <id>]
  payments page <memberId> [--dues-collection <id>]

Public commands (no API key):
  events list
  art list
  packing list
  packing catalog [--category <c>]
  directory list [--community <slug>] [--q <query>]
  marketplace search [--category <c>] [--q <query>] [--limit <n>] [--offset <n>]

Public write commands (require PLAYAOS_USER_KEY, a personal pk_user_* key):
  marketplace post --category <c> --title <t> --body <b> --reply-email <e> [--price <n>] [--location <l>] [--subcategory <s>]
  packing vote --item <catalogItemId> (--up | --down)
  packing add --name <n> --category <c> [--qty <n>]

Output is JSON: { "ok": true, "data": ... } on success (stdout); camp list commands
also return { "nextCursor": <string|null> } — pass it back as --cursor for the next page.
{ "ok": false, "error": { "code", "message", "status" } } on failure (stderr).

Auth:
  PLAYAOS_API_KEY=pk_live_*/pk_test_*  (from https://app.playaos.app/orgs/<orgId>/developer; camp commands only)
  PLAYAOS_USER_KEY=pk_user_*           (from https://playaos.app/dashboard/developer; public write commands)
  PLAYAOS_API_URL=https://...          (default https://api.playaos.app)
  Run "playaos setup" to print both key-creation URLs for your context.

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
    case "events":
      return eventsCommand(rest);
    case "art":
      return artCommand(rest);
    case "packing":
      return packingCommand(rest);
    case "directory":
      return directoryCommand(rest);
    case "marketplace":
      return marketplaceCommand(rest);
    case "setup":
      return setupCommand(rest);
    case "auth":
      return authCommand(rest);
    case "reports":
      return reportsCommand(rest);
    case "commitments":
      return commitmentsCommand(rest);
    case "waivers":
      return waiversCommand(rest);
    case "payments":
      return paymentsCommand(rest);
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
