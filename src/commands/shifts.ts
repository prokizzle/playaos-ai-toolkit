import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

interface ShiftRow {
  maxSlots?: number | null;
  shiftSignups?: unknown[];
}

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
    },
    "Usage: playaos shifts list [--year <year>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open]",
  );
  try {
    const auth = resolveAuth();
    const rows = await apiFetch<ShiftRow[]>({
      baseUrl: auth.baseUrl,
      apiKey: auth.apiKey,
      path: "/shifts",
      params: {
        year: values.year ? parseInt(values.year as string, 10) : undefined,
        fromDate: values.from as string | undefined,
        toDate: values.to as string | undefined,
        publishedOnly: values.published ? true : undefined,
      },
    });
    // Client-side filter to shifts with at least one open slot until the API exposes
    // one server-side (PLA-778). A null maxSlots is treated as unbounded (always open).
    const data = values.open
      ? rows.filter((s) => (s.maxSlots ?? Infinity) > (s.shiftSignups?.length ?? 0))
      : rows;
    printOk(data);
  } catch (err) {
    die(err);
  }
}
