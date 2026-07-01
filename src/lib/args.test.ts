import { describe, it, expect, vi, afterEach } from "vitest";

let exitCode: number | undefined;
let stderr = "";
vi.stubGlobal("process", {
  ...process,
  stderr: {
    write: (s: string) => {
      stderr += s;
    },
  },
  exit: (code: number) => {
    exitCode = code;
    throw new Error(`exit:${code}`);
  },
});

import { parseFlags, parseIntStrict, parseStrict } from "./args.js";

afterEach(() => {
  exitCode = undefined;
  stderr = "";
});

describe("parseIntStrict", () => {
  it("parses a whole non-negative integer", () => {
    expect(parseIntStrict("0")).toBe(0);
    expect(parseIntStrict("42")).toBe(42);
    expect(parseIntStrict("  7  ")).toBe(7);
  });

  it("returns null for decimals, trailing junk, or non-numeric input (no truncation)", () => {
    expect(parseIntStrict("1.5")).toBeNull();
    expect(parseIntStrict("10abc")).toBeNull();
    expect(parseIntStrict("2x")).toBeNull();
    expect(parseIntStrict("-1")).toBeNull();
    expect(parseIntStrict("")).toBeNull();
  });
});

describe("parseFlags", () => {
  it("parses flags that have values", () => {
    const values = parseFlags(["--status", "active"], { status: { type: "string" } }, "usage");
    expect(values.status).toBe("active");
  });

  it("exits 2 (usage) on a valueless string flag", () => {
    expect(() => parseFlags(["--status"], { status: { type: "string" } }, "usage")).toThrow("exit:2");
    expect(exitCode).toBe(2);
    expect(JSON.parse(stderr).error.code).toBe("usage");
  });

  it("exits 2 on an unknown flag", () => {
    expect(() => parseFlags(["--bogus", "x"], { status: { type: "string" } }, "usage")).toThrow("exit:2");
  });

  it("exits 2 on a stray positional", () => {
    expect(() => parseFlags(["extra"], { status: { type: "string" } }, "usage")).toThrow("exit:2");
  });
});

describe("parseStrict", () => {
  it("returns positionals and values", () => {
    const { positionals } = parseStrict(["m1"], {}, "usage");
    expect(positionals).toEqual(["m1"]);
  });

  it("exits 2 on an unknown flag-like token", () => {
    expect(() => parseStrict(["--help"], {}, "usage")).toThrow("exit:2");
    expect(exitCode).toBe(2);
  });
});
