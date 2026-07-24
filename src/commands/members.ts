import type { MemberRole } from "@playaos/api-client";
import { resolveClient } from "../lib/client.js";
import { parseFlags, parseIntStrict, parseStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function membersCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;

  if (sub === "list") {
    const values = parseFlags(
      rest,
      {
        status: { type: "string" },
        role: { type: "string" },
        cursor: { type: "string" },
        limit: { type: "string" },
      },
      "Usage: playaos members list [--status <status>] [--role <role>] [--cursor <c>] [--limit <n>]",
    );
    try {
      const client = resolveClient();
      const { data, nextCursor } = await client.members.list({
        status: values.status as string | undefined,
        role: values.role as MemberRole | undefined,
        cursor: values.cursor as string | undefined,
        limit: values.limit ? (parseIntStrict(values.limit as string) ?? undefined) : undefined,
      });
      printOk(data, { nextCursor });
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
      const client = resolveClient();
      printOk(await client.members.get(id));
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: members ${sub ?? ""}. Usage: playaos members list|get <id>`);
}
