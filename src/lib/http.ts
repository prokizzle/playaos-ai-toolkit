import { ApiError } from "./errors.js";

export interface BaseFetchOptions {
  baseUrl: string;
  /** Path under the API prefix, e.g. "/org" or "/playa/events". */
  path: string;
  params?: Record<string, string | number | boolean | undefined>;
}

export interface ApiFetchOptions extends BaseFetchOptions {
  apiKey: string;
}

/**
 * Build a full request URL from a base, an `/api/*` prefix, a path, and query
 * params. Skips undefined/false/NaN so an unset flag matches the unfiltered
 * default rather than sending a literal "false"/"NaN". Mirrors @playaos/api-client's buildUrl.
 */
function buildUrl(baseUrl: string, prefix: string, path: string, params?: BaseFetchOptions["params"]): string {
  const url = new URL(`${baseUrl}${prefix}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      // Skip undefined and false: the server coerces any present value (even the
      // string "false") as truthy, so omitting a false flag matches the
      // unfiltered default.
      if (value === undefined || value === false) continue;
      // Skip NaN (e.g. a non-numeric --year), which would otherwise be sent as the literal "NaN".
      if (typeof value === "number" && Number.isNaN(value)) continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Turn a non-ok Response into a thrown ApiError, parsing the `{ error, code }` body. */
async function throwApiError(res: Response): Promise<never> {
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

/**
 * Authenticated GET against the PlayaOS REST API. The CLI calls the API
 * directly rather than through @playaos/api-client (PLA-775); this helper is
 * the single place that knows the wire format: `/api/v1` prefix, Bearer auth,
 * and `{ error, code }` error bodies.
 */
export async function apiFetch<T = unknown>(opts: ApiFetchOptions): Promise<T> {
  const res = await fetch(buildUrl(opts.baseUrl, "/api/v1", opts.path, opts.params), {
    headers: { Authorization: `Bearer ${opts.apiKey}` },
  });
  if (!res.ok) await throwApiError(res);
  return res.json() as Promise<T>;
}

/**
 * Anonymous GET against the public gift-layer API (`/api/public/*`). These
 * endpoints take no API key — they are IP-rate-limited but need no Bearer — so
 * this helper sends no Authorization header. Backs the public read commands
 * (events, art, packing, directory, marketplace search) (PLA-860).
 */
export async function publicFetch<T = unknown>(opts: BaseFetchOptions): Promise<T> {
  const res = await fetch(buildUrl(opts.baseUrl, "/api/public", opts.path, opts.params));
  if (!res.ok) await throwApiError(res);
  return res.json() as Promise<T>;
}

export interface PublicPostOptions {
  baseUrl: string;
  /** Personal pk_user_* key — the request acts as this account. */
  apiKey: string;
  /** Path under /api/public, e.g. "/marketplace/listings". */
  path: string;
  body: unknown;
}

/**
 * Authenticated POST against the public gift-layer API (`/api/public/*`) as a
 * personal account. Sends `Authorization: Bearer pk_user_*` + a JSON body.
 * Backs the authenticated public write commands (marketplace post, packing
 * vote/add — M6.8 / PLA-886).
 */
export async function publicPost<T = unknown>(opts: PublicPostOptions): Promise<T> {
  const res = await fetch(buildUrl(opts.baseUrl, "/api/public", opts.path), {
    method: "POST",
    headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(opts.body),
  });
  if (!res.ok) await throwApiError(res);
  return res.json() as Promise<T>;
}
