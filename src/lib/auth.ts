import { UsageError } from "./errors.js";

export interface Auth {
  apiKey: string;
  baseUrl: string;
  toJSON(): { apiKey: string; baseUrl: string };
}

const DEFAULT_BASE_URL = "https://api.playaos.app";

/**
 * The API base URL from PLAYAOS_API_URL (default https://api.playaos.app), with
 * trailing slashes trimmed so `${baseUrl}/api/...` never doubles up. Needs no
 * API key — used by the anonymous public read commands (PLA-860).
 */
export function resolvePublicBaseUrl(): string {
  return (process.env.PLAYAOS_API_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function resolveAuth(): Auth {
  const apiKey = process.env.PLAYAOS_API_KEY?.trim();
  if (!apiKey) {
    throw new UsageError(
      "PLAYAOS_API_KEY is not set. Set it to your pk_live_* key from the PlayaOS developer page (https://playaos.app/developer).",
    );
  }
  const baseUrl = resolvePublicBaseUrl();
  return redactedAuth(apiKey, baseUrl);
}

/**
 * Resolve a PERSONAL account key (`pk_user_*`) for authenticated public writes
 * (marketplace post, packing vote/add — M6.8). This is a different credential
 * from the camp `PLAYAOS_API_KEY`: it acts as your gift-layer account, not a
 * camp, and is issued at https://playaos.app/dashboard/developer.
 */
export function resolveUserAuth(): Auth {
  const apiKey = process.env.PLAYAOS_USER_KEY?.trim();
  if (!apiKey) {
    throw new UsageError(
      "PLAYAOS_USER_KEY is not set. Set it to your personal pk_user_* key from https://playaos.app/dashboard/developer to post as your account.",
    );
  }
  return redactedAuth(apiKey, resolvePublicBaseUrl());
}

/**
 * An Auth whose JSON serialisation redacts the key (echoing only the public
 * pk_live_/pk_test_/pk_user_ prefix) so it can never leak into error output.
 */
function redactedAuth(apiKey: string, baseUrl: string): Auth {
  return {
    apiKey,
    baseUrl,
    toJSON() {
      const prefix = apiKey.match(/^pk_(?:live|test|user)_/)?.[0] ?? "";
      return { apiKey: `${prefix}[redacted]`, baseUrl };
    },
  };
}
