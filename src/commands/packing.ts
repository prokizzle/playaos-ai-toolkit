import { resolvePublicBaseUrl, resolveUserAuth } from "../lib/auth.js";
import { publicFetch, publicPost } from "../lib/http.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

const VOTE_USAGE = "Usage: playaos packing vote --item <catalogItemId> (--up | --down)";
const ADD_USAGE = "Usage: playaos packing add --name <name> --category <category> [--qty <n>]";

/**
 * `playaos packing list`    — canonical public packing list (no key).
 * `playaos packing catalog` — crowdsourced catalog, vote score desc (no key).
 * `playaos packing vote`    — up/down-vote a catalog item (needs PLAYAOS_USER_KEY).
 * `playaos packing add`     — add to your personal packing list (needs PLAYAOS_USER_KEY).
 */
export async function packingCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;

  if (sub === "list") {
    parseFlags(rest, {}, "Usage: playaos packing list");
    try {
      const data = await publicFetch({ baseUrl: resolvePublicBaseUrl(), path: "/packing-list" });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "catalog") {
    const values = parseFlags(
      rest,
      { category: { type: "string" } },
      "Usage: playaos packing catalog [--category <category>]",
    );
    try {
      const data = await publicFetch({
        baseUrl: resolvePublicBaseUrl(),
        path: "/packing/catalog",
        params: { category: values.category as string | undefined },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "vote") {
    // --up/--down rather than --value 1|-1: parseArgs treats a "-1" token as a
    // flag, so a numeric negative value can't be passed positionally.
    const values = parseFlags(
      rest,
      { item: { type: "string" }, up: { type: "boolean" }, down: { type: "boolean" } },
      VOTE_USAGE,
    );
    const item = values.item as string | undefined;
    const up = values.up === true;
    const down = values.down === true;
    // Require exactly one direction: up === down covers both-set and neither-set.
    if (!item || up === down) {
      usageError(VOTE_USAGE);
    }
    try {
      const auth = resolveUserAuth();
      const data = await publicPost({
        baseUrl: auth.baseUrl,
        apiKey: auth.apiKey,
        path: "/packing/catalog/vote",
        body: { catalogItemId: item, value: up ? 1 : -1 },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "add") {
    const values = parseFlags(
      rest,
      { name: { type: "string" }, category: { type: "string" }, qty: { type: "string" } },
      ADD_USAGE,
    );
    const name = values.name as string | undefined;
    const category = values.category as string | undefined;
    if (!name || !category) {
      usageError(ADD_USAGE);
    }
    // Strict parse: "1.5"/"2x" is a usage error, not a silent truncation.
    const qty = values.qty !== undefined ? parseIntStrict(values.qty as string) : undefined;
    if (qty !== undefined && (qty === null || qty < 1)) {
      usageError("--qty must be a positive integer");
    }
    try {
      const auth = resolveUserAuth();
      const data = await publicPost({
        baseUrl: auth.baseUrl,
        apiKey: auth.apiKey,
        path: "/packing/items",
        body: { name, category, ...(typeof qty === "number" ? { qty } : {}) },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: packing ${sub ?? ""}. Usage: playaos packing list|catalog|vote|add`);
}
