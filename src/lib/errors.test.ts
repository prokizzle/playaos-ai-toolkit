import { describe, it, expect } from "vitest";
import { UsageError } from "./errors.js";

describe("UsageError", () => {
  it("is an Error carrying its message and name", () => {
    const e = new UsageError("bad usage");
    expect(e.message).toBe("bad usage");
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(UsageError);
    expect(e.name).toBe("UsageError");
  });
});
