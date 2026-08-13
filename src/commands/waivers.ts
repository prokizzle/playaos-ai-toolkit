import { resolveClient } from "../lib/client.js";
import { parseFlags, parseStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

const STATUS_USAGE = "Usage: playaos waivers status --application <id>";
const SIGNED_PDF_USAGE = "Usage: playaos waivers signed-pdf <signatureId> [--application <id>]";

/**
 * `client.waivers.active`/`status`/`signedPdf` all take an orgId the CLI doesn't
 * otherwise need to know — resolve it from `org.get()` first, one extra call on the
 * same camp key.
 */
export async function waiversCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;

  if (sub === "active") {
    parseFlags(rest, {}, "Usage: playaos waivers active");
    try {
      const client = resolveClient();
      const org = await client.org.get();
      printOk(await client.waivers.active(org.id));
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "status") {
    const values = parseFlags(rest, { application: { type: "string" } }, STATUS_USAGE);
    const applicationId = values.application as string | undefined;
    if (!applicationId) {
      usageError(STATUS_USAGE);
    }
    try {
      const client = resolveClient();
      const org = await client.org.get();
      printOk(await client.waivers.status(org.id, { applicationId }));
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "signed-pdf") {
    const { values, positionals } = parseStrict(rest, { application: { type: "string" } }, SIGNED_PDF_USAGE);
    if (positionals.length !== 1) {
      usageError(SIGNED_PDF_USAGE);
    }
    const signatureId = positionals[0];
    const applicationId = values.application as string | undefined;
    try {
      const client = resolveClient();
      const org = await client.org.get();
      printOk(await client.waivers.signedPdf(org.id, signatureId, { applicationId }));
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: waivers ${sub ?? ""}. Usage: playaos waivers active|status|signed-pdf`);
}
