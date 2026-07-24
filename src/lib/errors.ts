/**
 * Raised for bad CLI invocation (unknown subcommand, missing argument). Maps to exit code 2.
 *
 * API errors are represented by `ApiClientError` from `@playaos/api-client`
 * (bundled at build time); the CLI no longer owns a bespoke `ApiError` (PLA-775).
 */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}
