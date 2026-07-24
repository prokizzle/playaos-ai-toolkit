import { resolveClient } from "../lib/client.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function duesCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: dues ${sub ?? ""}. Usage: playaos dues list`);
  }
  const values = parseFlags(
    rest,
    {
      user: { type: "string" },
      year: { type: "string" },
      status: { type: "string" },
      cursor: { type: "string" },
      limit: { type: "string" },
    },
    "Usage: playaos dues list [--user <id>] [--year <year>] [--status <unpaid|partial|paid>] [--cursor <c>] [--limit <n>]",
  );
  try {
    const client = resolveClient();
    // --status now filters server-side via the client's paymentStatus param (PLA-777).
    const { data, nextCursor } = await client.dues.list({
      userId: values.user as string | undefined,
      year: values.year ? (parseIntStrict(values.year as string) ?? undefined) : undefined,
      paymentStatus: values.status as "unpaid" | "partial" | "paid" | undefined,
      cursor: values.cursor as string | undefined,
      limit: values.limit ? (parseIntStrict(values.limit as string) ?? undefined) : undefined,
    });
    printOk(data, { nextCursor });
  } catch (err) {
    die(err);
  }
}
