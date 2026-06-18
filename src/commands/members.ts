import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/http.js";
import { parseFlags, parseStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function membersCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;

  if (sub === "list") {
    const values = parseFlags(
      rest,
      { status: { type: "string" }, role: { type: "string" } },
      "Usage: playaos members list [--status <status>] [--role <role>]",
    );
    try {
      const auth = resolveAuth();
      const data = await apiFetch({
        baseUrl: auth.baseUrl,
        apiKey: auth.apiKey,
        path: "/members",
        params: {
          status: values.status as string | undefined,
          role: values.role as string | undefined,
        },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "get") {
    // Strict, with a positional: a flag-like token (e.g. `--help`) is a usage error,
    // not a member id, and exactly one positional is required.
    const { positionals } = parseStrict(rest, {}, "Usage: playaos members get <id>");
    if (positionals.length !== 1) {
      usageError("Usage: playaos members get <id>");
    }
    const id = positionals[0];
    try {
      const auth = resolveAuth();
      const data = await apiFetch({
        baseUrl: auth.baseUrl,
        apiKey: auth.apiKey,
        path: `/members/${encodeURIComponent(id)}`,
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: members ${sub ?? ""}. Usage: playaos members list|get <id>`);
}
