import { createClient, type PlayaOSClient } from "@playaos/api-client";
import { resolveAuth } from "./auth.js";

/**
 * Build an authenticated PlayaOS API client for the camp commands. Resolves the
 * camp API key + base URL (PLAYAOS_API_KEY / PLAYAOS_API_URL) and hands them to
 * @playaos/api-client, which owns the `/api/v1` wire format. This is the single
 * choke-point for the authenticated surface, replacing the bespoke apiFetch
 * (PLA-775). @playaos/api-client is bundled into the CLI at build time (tsup
 * noExternal), so the published package keeps its zero-runtime-dependency shape.
 */
export function resolveClient(): PlayaOSClient {
  const auth = resolveAuth();
  return createClient({ baseUrl: auth.baseUrl, apiKey: auth.apiKey });
}
