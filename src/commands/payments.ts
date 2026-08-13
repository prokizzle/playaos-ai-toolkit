import { resolveClient } from "../lib/client.js";
import { parseStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

const PAGE_USAGE = "Usage: playaos payments page <memberId> [--dues-collection <id>]";

export async function paymentsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "page") {
    usageError(`Unknown subcommand: payments ${sub ?? ""}. Usage: playaos payments page <memberId>`);
  }
  const { values, positionals } = parseStrict(rest, { "dues-collection": { type: "string" } }, PAGE_USAGE);
  if (positionals.length !== 1) {
    usageError(PAGE_USAGE);
  }
  const memberId = positionals[0];
  try {
    const client = resolveClient();
    printOk(await client.payments.page(memberId, values["dues-collection"] as string | undefined));
  } catch (err) {
    die(err);
  }
}
