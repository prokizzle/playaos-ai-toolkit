import { resolveClient } from "../lib/client.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function orgCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "get") {
    usageError(`Unknown subcommand: org ${sub ?? ""}. Usage: playaos org get`);
  }
  if (rest.length > 0) {
    usageError(`playaos org get takes no arguments. Got: ${rest.join(" ")}`);
  }
  try {
    const client = resolveClient();
    printOk(await client.org.get());
  } catch (err) {
    die(err);
  }
}
