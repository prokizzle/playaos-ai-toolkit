import { ApiClientError } from "@playaos/api-client";
import { ORG_DEVELOPER_URL, USER_DEVELOPER_URL, detectKeyTier } from "../lib/auth.js";
import { resolveClient } from "../lib/client.js";
import { printOk, die, usageError } from "../lib/output.js";

const USAGE = "Usage: playaos auth test";

interface KeyReport {
  valid: boolean;
  tier: string;
  message?: string;
  org?: { id: string; name: string; slug: string };
}

/**
 * `playaos auth test` (PLAYAAI-13) — validates whichever of PLAYAOS_API_KEY /
 * PLAYAOS_USER_KEY are set and reports tier + scope per key. Exits 3 (auth)
 * only when NO configured key resolves as valid; a single bad key alongside
 * a good one is reported in the data payload, not a hard failure.
 */
export async function authCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "test") {
    usageError(`Unknown subcommand: auth ${sub ?? ""}. ${USAGE}`);
  }
  if (rest.length > 0) {
    usageError(`playaos auth test takes no arguments. Got: ${rest.join(" ")} — ${USAGE}`);
  }

  const campKey = process.env.PLAYAOS_API_KEY?.trim();
  const userKey = process.env.PLAYAOS_USER_KEY?.trim();
  if (!campKey && !userKey) {
    usageError(
      `Neither PLAYAOS_API_KEY nor PLAYAOS_USER_KEY is set. Create an org key at ${ORG_DEVELOPER_URL} or a personal key at ${USER_DEVELOPER_URL}.`,
    );
  }

  const results: Record<string, KeyReport> = {};

  if (campKey) {
    const tier = detectKeyTier(campKey);
    if (tier === "user") {
      results.camp = {
        valid: false,
        tier,
        message: `looks like a personal key (pk_user_*) — camp commands need pk_live_*/pk_test_* from ${ORG_DEVELOPER_URL}`,
      };
    } else {
      try {
        const org = await resolveClient().org.get();
        results.camp = { valid: true, tier, org: { id: org.id, name: org.name, slug: org.slug } };
      } catch (err) {
        results.camp = {
          valid: false,
          tier,
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }

  if (userKey) {
    const tier = detectKeyTier(userKey);
    results.personal =
      tier === "user"
        ? {
            valid: true,
            tier,
            message: "key format valid; no read-only endpoint exists yet to verify scope live",
          }
        : {
            valid: false,
            tier,
            message: `looks like an org key (pk_${tier}_*) — personal writes need pk_user_* from ${USER_DEVELOPER_URL}`,
          };
  }

  const anyValid = Object.values(results).some((r) => r.valid);
  if (!anyValid) {
    const detail = Object.entries(results)
      .map(([key, r]) => `${key}: ${r.message}`)
      .join("; ");
    die(new ApiClientError(401, "invalid_key", `No configured key is valid. ${detail}`));
  }

  printOk(results);
}
