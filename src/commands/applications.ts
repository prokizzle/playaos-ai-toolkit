import type { ApplicationStatus } from "@playaos/api-client";
import { resolveClient } from "../lib/client.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function applicationsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: applications ${sub ?? ""}. Usage: playaos applications list`);
  }
  const values = parseFlags(
    rest,
    {
      status: { type: "string" },
      year: { type: "string" },
      cursor: { type: "string" },
      limit: { type: "string" },
    },
    "Usage: playaos applications list [--status <status>] [--year <year>] [--cursor <c>] [--limit <n>]",
  );
  try {
    const client = resolveClient();
    const { data, nextCursor } = await client.applications.list({
      status: values.status as ApplicationStatus | undefined,
      year: values.year ? (parseIntStrict(values.year as string) ?? undefined) : undefined,
      cursor: values.cursor as string | undefined,
      limit: values.limit ? (parseIntStrict(values.limit as string) ?? undefined) : undefined,
    });
    printOk(data, { nextCursor });
  } catch (err) {
    die(err);
  }
}
