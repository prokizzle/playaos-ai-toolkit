import { UsageError } from "./errors.js";

export interface Auth {
  apiKey: string;
  baseUrl: string;
  toJSON(): { apiKey: string; baseUrl: string };
}

const DEFAULT_BASE_URL = "https://api.playaos.app";

/**
 * Org key creation entry point. There is no key-creation URL that works
 * without knowing the org id up front (the real page is
 * `/orgs/<orgId>/developer`); this is the closest direct link when no id is
 * known yet — the org picker, one click from Developer (PLAYAAI-13).
 */
export const ORG_DEVELOPER_URL = "https://app.playaos.app/orgs";

/** Personal key creation page — a fixed URL, no org context needed. */
export const USER_DEVELOPER_URL = "https://playaos.app/dashboard/developer";

export type KeyTier = "live" | "test" | "user" | "unknown";

/** Classify a key by its `pk_<tier>_` prefix, for tier-mismatch detection. */
export function detectKeyTier(key: string): KeyTier {
  if (key.startsWith("pk_live_")) return "live";
  if (key.startsWith("pk_test_")) return "test";
  if (key.startsWith("pk_user_")) return "user";
  return "unknown";
}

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
      `PLAYAOS_API_KEY is not set. Create an org key (pk_live_*) at ${ORG_DEVELOPER_URL} (select your camp, then Developer).`,
    );
  }
  if (detectKeyTier(apiKey) === "user") {
    throw new UsageError(
      `PLAYAOS_API_KEY is a personal key (pk_user_*) — camp commands need an org key (pk_live_*/pk_test_*) from ${ORG_DEVELOPER_URL}. Personal keys go in PLAYAOS_USER_KEY instead.`,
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
      `PLAYAOS_USER_KEY is not set. Create a personal pk_user_* key at ${USER_DEVELOPER_URL} to post as your account.`,
    );
  }
  const tier = detectKeyTier(apiKey);
  if (tier === "live" || tier === "test") {
    throw new UsageError(
      `PLAYAOS_USER_KEY is an org key (pk_${tier}_*) — public writes need a personal key (pk_user_*) from ${USER_DEVELOPER_URL}. Org keys go in PLAYAOS_API_KEY instead.`,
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
