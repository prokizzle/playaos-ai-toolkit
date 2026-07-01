import { resolvePublicBaseUrl, resolveUserAuth } from "../lib/auth.js";
import { publicFetch, publicPost } from "../lib/http.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

const POST_USAGE =
  "Usage: playaos marketplace post --category <category> --title <title> --body <body> --reply-email <email> [--price <n>] [--location <l>] [--subcategory <s>]";

/**
 * `playaos marketplace search` — public listings browse (no key).
 * `playaos marketplace post`   — create a listing as your account (needs PLAYAOS_USER_KEY).
 */
export async function marketplaceCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;

  if (sub === "search") {
    const values = parseFlags(
      rest,
      {
        category: { type: "string" },
        q: { type: "string" },
        limit: { type: "string" },
        offset: { type: "string" },
      },
      "Usage: playaos marketplace search [--category <category>] [--q <query>] [--limit <n>] [--offset <n>]",
    );
    try {
      const data = await publicFetch({
        baseUrl: resolvePublicBaseUrl(),
        path: "/marketplace/listings",
        params: {
          category: values.category as string | undefined,
          q: values.q as string | undefined,
          limit: values.limit ? parseInt(values.limit as string, 10) : undefined,
          offset: values.offset ? parseInt(values.offset as string, 10) : undefined,
        },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "post") {
    const values = parseFlags(
      rest,
      {
        category: { type: "string" },
        title: { type: "string" },
        body: { type: "string" },
        "reply-email": { type: "string" },
        price: { type: "string" },
        location: { type: "string" },
        subcategory: { type: "string" },
      },
      POST_USAGE,
    );
    const category = values.category as string | undefined;
    const title = values.title as string | undefined;
    const listingBody = values.body as string | undefined;
    const replyEmail = values["reply-email"] as string | undefined;
    if (!category || !title || !listingBody || !replyEmail) {
      usageError(POST_USAGE);
    }
    // Only include price when supplied. Strict parse so "1.5"/"10abc" is a usage
    // error, not a silent truncation; the API rejects a null optional field.
    const price = values.price !== undefined ? parseIntStrict(values.price as string) : undefined;
    if (values.price !== undefined && price === null) {
      usageError("--price must be a non-negative integer (whole dollars)");
    }
    try {
      const auth = resolveUserAuth();
      const data = await publicPost({
        baseUrl: auth.baseUrl,
        apiKey: auth.apiKey,
        path: "/marketplace/listings",
        body: {
          category,
          title,
          body: listingBody,
          replyEmail,
          ...(typeof price === "number" ? { price } : {}),
          ...(values.location ? { location: values.location as string } : {}),
          ...(values.subcategory ? { subcategory: values.subcategory as string } : {}),
        },
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: marketplace ${sub ?? ""}. Usage: playaos marketplace search|post`);
}
