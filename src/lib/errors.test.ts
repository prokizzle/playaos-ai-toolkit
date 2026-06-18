import { describe, it, expect } from "vitest";
import { ApiError, UsageError } from "./errors.js";

describe("ApiError", () => {
  it("carries status, code, and message", () => {
    const e = new ApiError(404, "NOT_FOUND", "missing");
    expect(e.status).toBe(404);
    expect(e.code).toBe("NOT_FOUND");
    expect(e.message).toBe("missing");
  });

  it("is an Error and an ApiError with the right name", () => {
    const e = new ApiError(401, "UNAUTHORIZED", "bad key");
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.name).toBe("ApiError");
  });
});

describe("UsageError", () => {
  it("is an Error carrying its message and name", () => {
    const e = new UsageError("bad usage");
    expect(e.message).toBe("bad usage");
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(UsageError);
    expect(e.name).toBe("UsageError");
  });
});
