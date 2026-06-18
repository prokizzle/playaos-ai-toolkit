import { describe, it, expect } from "vitest";
import { ApiError, UsageError } from "./errors.js";
import { mapError } from "./output.js";

describe("mapError", () => {
  it("maps 401 to auth exit 3", () => {
    const result = mapError(new ApiError(401, "UNAUTHORIZED", "bad key"));
    expect(result.exitCode).toBe(3);
    expect(result.body.error.code).toBe("auth");
    expect(result.body.error.status).toBe(401);
  });

  it("maps 403 to auth exit 3", () => {
    const result = mapError(new ApiError(403, "FORBIDDEN", "no access"));
    expect(result.exitCode).toBe(3);
    expect(result.body.error.code).toBe("auth");
  });

  it("maps 404 to not_found exit 4", () => {
    const result = mapError(new ApiError(404, "NOT_FOUND", "missing"));
    expect(result.exitCode).toBe(4);
    expect(result.body.error.code).toBe("not_found");
  });

  it("maps 429 to rate_limit exit 5, reading retryAfter from the message hint", () => {
    const result = mapError(new ApiError(429, "RATE_LIMITED", "slow down. retry-after: 30"));
    expect(result.exitCode).toBe(5);
    expect(result.body.error.code).toBe("rate_limit");
    expect(result.body.error.retryAfter).toBe(30);
  });

  it("prefers ApiError.retryAfter (from the Retry-After header) over the message hint", () => {
    const result = mapError(new ApiError(429, "RATE_LIMITED", "slow down. retry-after: 30", 99));
    expect(result.body.error.retryAfter).toBe(99);
  });

  it("maps network TypeError to generic exit 1", () => {
    const result = mapError(new TypeError("fetch failed"));
    expect(result.exitCode).toBe(1);
    expect(result.body.error.code).toBe("network");
  });

  it("maps unknown error to generic exit 1", () => {
    const result = mapError(new Error("something broke"));
    expect(result.exitCode).toBe(1);
    expect(result.body.error.code).toBe("api_error");
  });

  it("maps UsageError to usage exit 2", () => {
    const result = mapError(new UsageError("Usage: playaos org get"));
    expect(result.exitCode).toBe(2);
    expect(result.body.error.code).toBe("usage");
  });
});
