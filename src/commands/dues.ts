import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

interface DuesRow {
  paymentStatus?: string | null;
}

export async function duesCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: dues ${sub ?? ""}. Usage: playaos dues list`);
  }
  const values = parseFlags(
    rest,
    { user: { type: "string" }, year: { type: "string" }, status: { type: "string" } },
    "Usage: playaos dues list [--user <id>] [--year <year>] [--status <paymentStatus>]",
  );
  try {
    const auth = resolveAuth();
    const rows = await apiFetch<DuesRow[]>({
      baseUrl: auth.baseUrl,
      apiKey: auth.apiKey,
      path: "/dues",
      params: {
        userId: values.user as string | undefined,
        year: values.year ? parseInt(values.year as string, 10) : undefined,
      },
    });
    // Client-side filter on paymentStatus until the API exposes one server-side (PLA-777).
    const status = values.status as string | undefined;
    const data = status
      ? rows.filter((r) => (r.paymentStatus ?? "").toLowerCase() === status.toLowerCase())
      : rows;
    printOk(data);
  } catch (err) {
    die(err);
  }
}
