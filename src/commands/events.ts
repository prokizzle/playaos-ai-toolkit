import { resolvePublicBaseUrl } from "../lib/auth.js";
import { publicFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

/**
 * `playaos events list` — public Burning Man events feed. No API key; the server
 * returns the full dataset (filter client-side).
 */
export async function eventsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: events ${sub ?? ""}. Usage: playaos events list`);
  }
  parseFlags(rest, {}, "Usage: playaos events list");
  try {
    const data = await publicFetch({ baseUrl: resolvePublicBaseUrl(), path: "/playa/events" });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
