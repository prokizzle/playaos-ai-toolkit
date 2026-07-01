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
  return {
    apiKey,
    baseUrl,
    // Redact the key from JSON serialisation so it can never leak into error output.
    // Echo only the public pk_live_/pk_test_ prefix so the placeholder isn't misleading.
    toJSON() {
      const prefix = apiKey.match(/^pk_(?:live|test)_/)?.[0] ?? "";
      return { apiKey: `${prefix}[redacted]`, baseUrl };
    },
  };
}
