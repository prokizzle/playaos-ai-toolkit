import { resolvePublicBaseUrl } from "../lib/auth.js";
import { publicFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

/**
 * `playaos directory list` — public camp directory. No API key. `--community`
 * (community slug) and `--q` (fuzzy name search) are server-side filters.
 */
export async function directoryCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(
      `Unknown subcommand: directory ${sub ?? ""}. Usage: playaos directory list [--community <slug>] [--q <query>]`,
    );
  }
  const values = parseFlags(
    rest,
    { community: { type: "string" }, q: { type: "string" } },
    "Usage: playaos directory list [--community <slug>] [--q <query>]",
  );
  try {
    const data = await publicFetch({
      baseUrl: resolvePublicBaseUrl(),
      path: "/directory",
      params: {
        community: values.community as string | undefined,
        q: values.q as string | undefined,
      },
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
