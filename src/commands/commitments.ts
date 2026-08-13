import { resolveClient } from "../lib/client.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function commitmentsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: commitments ${sub ?? ""}. Usage: playaos commitments list`);
  }
  parseFlags(rest, {}, "Usage: playaos commitments list");
  try {
    const client = resolveClient();
    const { commitments } = await client.commitments.list();
    printOk(commitments);
  } catch (err) {
    die(err);
  }
}
