import { resolvePublicBaseUrl } from "../lib/auth.js";
import { publicFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

/**
 * `playaos packing list` — the canonical public packing list (categories of
 * suggested items). No API key.
 */
export async function packingCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: packing ${sub ?? ""}. Usage: playaos packing list`);
  }
  parseFlags(rest, {}, "Usage: playaos packing list");
  try {
    const data = await publicFetch({ baseUrl: resolvePublicBaseUrl(), path: "/packing-list" });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
