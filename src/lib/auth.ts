import { UsageError } from "./errors.js";

export interface Auth {
  apiKey: string;
  baseUrl: string;
  toJSON(): { apiKey: string; baseUrl: string };
}

const DEFAULT_BASE_URL = "https://api.playaos.app";

export function resolveAuth(): Auth {
  const apiKey = process.env.PLAYAOS_API_KEY?.trim();
  if (!apiKey) {
    throw new UsageError(
      "PLAYAOS_API_KEY is not set. Set it to your pk_live_* key from the PlayaOS developer page (https://playaos.app/developer).",
    );
  }
  // Trim trailing slashes so `${baseUrl}/api/v1...` never doubles up. Mirrors @playaos/api-client.
  const baseUrl = (process.env.PLAYAOS_API_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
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
