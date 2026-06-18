import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/http.js";
import { parseFlags } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function applicationsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: applications ${sub ?? ""}. Usage: playaos applications list`);
  }
  const values = parseFlags(
    rest,
    { status: { type: "string" }, year: { type: "string" } },
    "Usage: playaos applications list [--status <status>] [--year <year>]",
  );
  try {
    const auth = resolveAuth();
    const data = await apiFetch({
      baseUrl: auth.baseUrl,
      apiKey: auth.apiKey,
      path: "/applications",
      params: {
        status: values.status as string | undefined,
        year: values.year ? parseInt(values.year as string, 10) : undefined,
      },
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
