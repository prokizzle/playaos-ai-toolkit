/**
 * Error raised when the PlayaOS REST API returns a non-2xx response.
 *
 * The CLI talks to the API directly (raw fetch) and owns this type rather than
 * importing `ApiClientError` from `@playaos/api-client`, so the published CLI
 * has no runtime dependency. Re-coupling is tracked in PLA-775.
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    /** Seconds to wait before retrying, parsed from the Retry-After header on 429s. */
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Raised for bad CLI invocation (unknown subcommand, missing argument). Maps to exit code 2. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}
