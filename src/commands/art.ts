import { resolvePublicBaseUrl } from "../lib/auth.js";
import { publicFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

/**
 * `playaos art list` — public Burning Man art installations feed. No API key; the
 * server returns the full dataset (filter client-side).
 */
export async function artCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: art ${sub ?? ""}. Usage: playaos art list`);
  }
  parseFlags(rest, {}, "Usage: playaos art list");
  try {
    const data = await publicFetch({ baseUrl: resolvePublicBaseUrl(), path: "/playa/art" });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
