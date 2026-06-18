import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/http.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function orgCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "get") {
    usageError(`Unknown subcommand: org ${sub ?? ""}. Usage: playaos org get`);
  }
  if (rest.length > 0) {
    usageError(`playaos org get takes no arguments. Got: ${rest.join(" ")}`);
  }
  try {
    const auth = resolveAuth();
    const data = await apiFetch({ baseUrl: auth.baseUrl, apiKey: auth.apiKey, path: "/org" });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
