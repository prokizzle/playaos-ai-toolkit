import { resolveClient } from "../lib/client.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function shiftsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: shifts ${sub ?? ""}. Usage: playaos shifts list`);
  }
  const values = parseFlags(
    rest,
    {
      year: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      published: { type: "boolean" },
      open: { type: "boolean" },
      cursor: { type: "string" },
      limit: { type: "string" },
    },
    "Usage: playaos shifts list [--year <year>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open] [--cursor <c>] [--limit <n>]",
  );
  try {
    const client = resolveClient();
    // --open filters client-side (PLAYAAI-1): the live API 500s on
    // openOnly=true, so this doesn't forward it — it fetches the page
    // normally and filters the shifts with a free slot itself, same as the
    // pre-PLA-775 stopgap. Filtering happens after pagination, so a page can
    // come back with fewer rows than --limit when --open narrows it.
    const { data, nextCursor } = await client.shifts.list({
      year: values.year ? (parseIntStrict(values.year as string) ?? undefined) : undefined,
      fromDate: values.from as string | undefined,
      toDate: values.to as string | undefined,
      publishedOnly: values.published ? true : undefined,
      cursor: values.cursor as string | undefined,
      limit: values.limit ? (parseIntStrict(values.limit as string) ?? undefined) : undefined,
    });
    const rows = values.open
      ? data.filter((s) => (s.maxSlots ?? Infinity) > (s.shiftSignups?.length ?? 0))
      : data;
    printOk(rows, { nextCursor });
  } catch (err) {
    die(err);
  }
}
