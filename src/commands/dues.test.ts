import { describe, it, expect, vi, afterEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

let stdout = "";
let stderr = "";
vi.stubGlobal("process", {
  ...process,
  stdout: {
    write: (s: string) => {
      stdout += s;
    },
  },
  stderr: {
    write: (s: string) => {
      stderr += s;
    },
  },
  exit: (code: number) => {
    throw new Error(`exit:${code}`);
  },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockFetch.mockReset();
});

/** A @playaos/api-client Paginated<T> envelope response. */
function page(data: unknown[], nextCursor: string | null = null) {
  return { ok: true, json: async () => ({ data, nextCursor }) };
}

import { duesCommand } from "./dues.js";

describe("dues list", () => {
  it("fetches /api/v1/dues and returns the envelope data", async () => {
    mockFetch.mockResolvedValueOnce(page([{ userId: "u1", paymentStatus: "unpaid" }]));
    await duesCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/dues");
  });

  it("passes --user as userId and --year as query params", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await duesCommand(["list", "--user", "u-123", "--year", "2025"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("userId=u-123");
    expect(url).toContain("year=2025");
  });

  it("sends --status server-side as paymentStatus (PLA-777), not filtering client-side", async () => {
    mockFetch.mockResolvedValueOnce(page([{ userId: "u1", paymentStatus: "unpaid" }]));
    await duesCommand(["list", "--status", "unpaid"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("paymentStatus=unpaid");
    // The server does the filtering now: the CLI returns exactly what it received.
    expect(JSON.parse(stdout).data).toHaveLength(1);
  });

  it("emits nextCursor and forwards --cursor and --limit for pagination (PLA-779)", async () => {
    mockFetch.mockResolvedValueOnce(page([{ userId: "u2" }], "next-page-token"));
    await duesCommand(["list", "--cursor", "c-abc", "--limit", "25"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("cursor=c-abc");
    expect(url).toContain("limit=25");
    expect(JSON.parse(stdout).nextCursor).toBe("next-page-token");
  });

  it("skips a non-numeric --year rather than sending NaN", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await duesCommand(["list", "--year", "abc"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("year");
    expect(url).not.toContain("NaN");
  });

  it("maps a 429 through the client to exit 5 rate_limit, reading retryAfter from the header (contract)", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      headers: new Headers({ "retry-after": "42" }),
      json: async () => ({ error: "slow down", code: "RATE_LIMITED" }),
    });
    await expect(duesCommand(["list"])).rejects.toThrow("exit:5");
    const body = JSON.parse(stderr);
    expect(body.error.code).toBe("rate_limit");
    expect(body.error.status).toBe(429);
    expect(body.error.retryAfter).toBe(42);
  });

  it("maps a 500 through the client to exit 1 api_error (contract)", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: async () => ({ error: "boom", code: "INTERNAL" }),
    });
    await expect(duesCommand(["list"])).rejects.toThrow("exit:1");
    const body = JSON.parse(stderr);
    expect(body.error.code).toBe("api_error");
    expect(body.error.status).toBe(500);
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(duesCommand(["pay"])).rejects.toThrow("exit:2");
  });

  it("exits 2 (usage) on a valueless --status, without crashing or calling the API", async () => {
    await expect(duesCommand(["list", "--status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
