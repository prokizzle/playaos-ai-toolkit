import { ApiClientError } from "@playaos/api-client";
import { UsageError } from "./errors.js";

export interface ErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
    status?: number;
    retryAfter?: number;
  };
}

export interface OkBody<T = unknown> {
  ok: true;
  data: T;
  // Cursor pagination (PLA-779): camp list commands set this from the API's Paginated
  // envelope (a token, or null on the last page). Pass it back as --cursor for the next page.
  nextCursor?: string | null;
}

export interface MappedError {
  exitCode: number;
  body: ErrorBody;
}

/** Pure mapping from a thrown value to an exit code + JSON error body. */
export function mapError(err: unknown): MappedError {
  if (err instanceof UsageError) {
    return { exitCode: 2, body: { ok: false, error: { code: "usage", message: err.message } } };
  }

  if (err instanceof ApiClientError) {
    if (err.status === 401 || err.status === 403) {
      return {
        exitCode: 3,
        body: { ok: false, error: { code: "auth", message: err.message, status: err.status } },
      };
    }
    if (err.status === 404) {
      return {
        exitCode: 4,
        body: { ok: false, error: { code: "not_found", message: err.message, status: err.status } },
      };
    }
    if (err.status === 429) {
      // Prefer the parsed Retry-After header; fall back to a hint embedded in the message.
      const match = err.message.match(/retry-after:\s*(\d+)/i);
      const retryAfter = err.retryAfter ?? (match ? parseInt(match[1], 10) : undefined);
      return {
        exitCode: 5,
        body: {
          ok: false,
          error: { code: "rate_limit", message: err.message, status: err.status, retryAfter },
        },
      };
    }
    return {
      exitCode: 1,
      body: { ok: false, error: { code: "api_error", message: err.message, status: err.status } },
    };
  }

  if (err instanceof TypeError && err.message.toLowerCase().includes("fetch")) {
    return {
      exitCode: 1,
      body: { ok: false, error: { code: "network", message: err.message } },
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  return {
    exitCode: 1,
    body: { ok: false, error: { code: "api_error", message } },
  };
}

export function printOk<T>(data: T, opts?: { nextCursor?: string | null }): void {
  const body: OkBody<T> = { ok: true, data };
  if (opts?.nextCursor !== undefined) body.nextCursor = opts.nextCursor;
  process.stdout.write(JSON.stringify(body) + "\n");
}

export function printError(err: unknown): number {
  const { exitCode, body } = mapError(err);
  process.stderr.write(JSON.stringify(body) + "\n");
  return exitCode;
}

/** Print the mapped error and exit with its code. */
export function die(err: unknown): never {
  process.exit(printError(err));
}

/** Print a usage error and exit 2. */
export function usageError(message: string): never {
  die(new UsageError(message));
}
