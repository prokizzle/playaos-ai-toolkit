import { ApiError } from "./errors.js";

export interface ApiFetchOptions {
  baseUrl: string;
  apiKey: string;
  /** Path under /api/v1, e.g. "/org" or "/members/abc". */
  path: string;
  params?: Record<string, string | number | boolean | undefined>;
}

/**
 * Authenticated GET against the PlayaOS REST API. The CLI calls the API
 * directly rather than through @playaos/api-client (PLA-775); this helper is
 * the single place that knows the wire format: `/api/v1` prefix, Bearer auth,
 * and `{ error, code }` error bodies.
 */
export async function apiFetch<T = unknown>(opts: ApiFetchOptions): Promise<T> {
  const url = new URL(`${opts.baseUrl}/api/v1${opts.path}`);
  if (opts.params) {
    for (const [key, value] of Object.entries(opts.params)) {
      // Skip undefined and false: the server coerces any present value (even the
      // string "false") as truthy, so omitting a false flag matches the
      // unfiltered default. Mirrors @playaos/api-client's buildUrl.
      if (value === undefined || value === false) continue;
      // Skip NaN (e.g. a non-numeric --year), which would otherwise be sent as the literal "NaN".
      if (typeof value === "number" && Number.isNaN(value)) continue;
      url.searchParams.set(key, String(value));
    }
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${opts.apiKey}` },
  });
  if (!res.ok) {
    let body: { error?: string; code?: string } = {};
    try {
      body = (await res.json()) as { error?: string; code?: string };
    } catch {
      // Non-JSON error body — fall back to statusText below.
    }
    const retryHeader = res.headers?.get?.("retry-after")?.trim();
    const retryAfter = retryHeader && /^\d+$/.test(retryHeader) ? parseInt(retryHeader, 10) : undefined;
    throw new ApiError(res.status, body.code ?? "UNKNOWN", body.error ?? res.statusText, retryAfter);
  }
  return res.json() as Promise<T>;
}
