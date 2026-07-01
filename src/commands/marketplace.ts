import { resolvePublicBaseUrl } from "../lib/auth.js";
import { publicFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

/**
 * `playaos marketplace search` — public marketplace listings. No API key.
 * `--category`, `--q` (full-text search), `--limit` (max 100, default 50), and
 * `--offset` are server-side. A non-numeric `--limit`/`--offset` parses to NaN
 * and is dropped (see http.buildUrl), falling back to the server default.
 */
export async function marketplaceCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "search") {
    usageError(
      `Unknown subcommand: marketplace ${sub ?? ""}. Usage: playaos marketplace search [--category <category>] [--q <query>] [--limit <n>] [--offset <n>]`,
    );
  }
  const values = parseFlags(
    rest,
    {
      category: { type: "string" },
      q: { type: "string" },
      limit: { type: "string" },
      offset: { type: "string" },
    },
    "Usage: playaos marketplace search [--category <category>] [--q <query>] [--limit <n>] [--offset <n>]",
  );
  try {
    const data = await publicFetch({
      baseUrl: resolvePublicBaseUrl(),
      path: "/marketplace/listings",
      params: {
        category: values.category as string | undefined,
        q: values.q as string | undefined,
        limit: values.limit ? parseInt(values.limit as string, 10) : undefined,
        offset: values.offset ? parseInt(values.offset as string, 10) : undefined,
      },
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
