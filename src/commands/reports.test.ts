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

/** A @playaos/api-client Paginated<T> envelope response, keyed by which /api/v1/* path it's for. */
function page(data: unknown[], nextCursor: string | null = null) {
  return { ok: true, json: async () => ({ data, nextCursor }) };
}

function mockByPath(routes: Record<string, unknown[][]>) {
  const calls: Record<string, number> = {};
  mockFetch.mockImplementation((url: string) => {
    for (const [path, pages] of Object.entries(routes)) {
      if (url.includes(path)) {
        const i = calls[path] ?? 0;
        calls[path] = i + 1;
        const isLast = i === pages.length - 1;
        return Promise.resolve(page(pages[i], isLast ? null : "next"));
      }
    }
    throw new Error(`unmocked path: ${url}`);
  });
}

import { reportsCommand } from "./reports.js";

describe("reports summary", () => {
  it("rolls up dues by paymentStatus, shift coverage, and applications by status", async () => {
    mockByPath({
      "/dues": [[{ paymentStatus: "paid" }, { paymentStatus: "paid" }, { paymentStatus: "unpaid" }]],
      "/shifts": [
        [
          { maxSlots: 2, shiftSignups: [{}, {}] }, // filled
          { maxSlots: 2, shiftSignups: [{}] }, // open
          { maxSlots: null, shiftSignups: [] }, // open (unlimited)
        ],
      ],
      "/applications": [[{ status: "pending" }, { status: "approved" }, { status: null }]],
    });

    await reportsCommand(["summary"]);
    const result = JSON.parse(stdout);

    expect(result.ok).toBe(true);
    expect(result.data.year).toBeNull();
    expect(result.data.dues).toEqual({ total: 3, byStatus: { paid: 2, unpaid: 1 }, truncated: false });
    expect(result.data.shifts).toEqual({ total: 3, open: 2, filled: 1, truncated: false });
    expect(result.data.applications).toEqual({
      total: 3,
      byStatus: { pending: 1, approved: 1, unknown: 1 },
      truncated: false,
    });
  });

  it("passes --year through to all three list calls", async () => {
    mockByPath({ "/dues": [[]], "/shifts": [[]], "/applications": [[]] });
    await reportsCommand(["summary", "--year", "2025"]);
    expect(JSON.parse(stdout).data.year).toBe(2025);
    for (const call of mockFetch.mock.calls) {
      expect(call[0]).toContain("year=2025");
    }
  });

  it("follows cursor pagination across multiple pages", async () => {
    mockByPath({
      "/dues": [[{ paymentStatus: "paid" }], [{ paymentStatus: "unpaid" }]],
      "/shifts": [[]],
      "/applications": [[]],
    });
    await reportsCommand(["summary"]);
    const result = JSON.parse(stdout);
    expect(result.data.dues.total).toBe(2);
    expect(result.data.dues.byStatus).toEqual({ paid: 1, unpaid: 1 });
  });

  it("marks a resource truncated when it never returns a null nextCursor", async () => {
    // Every call for /dues returns a non-null nextCursor, forcing the MAX_PAGES cap.
    mockFetch.mockImplementation((url: string) => {
      if (url.includes("/dues")) return Promise.resolve(page([{ paymentStatus: "paid" }], "always-next"));
      return Promise.resolve(page([]));
    });
    await reportsCommand(["summary"]);
    const result = JSON.parse(stdout);
    expect(result.data.dues.truncated).toBe(true);
    expect(result.data.dues.total).toBe(50); // MAX_PAGES * 1 row/page
  });

  it("skips a non-numeric --year rather than sending NaN", async () => {
    mockByPath({ "/dues": [[]], "/shifts": [[]], "/applications": [[]] });
    await reportsCommand(["summary", "--year", "abc"]);
    expect(JSON.parse(stdout).data.year).toBeNull();
    for (const call of mockFetch.mock.calls) {
      expect(call[0]).not.toContain("year");
    }
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(reportsCommand(["breakdown"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a stray flag, without calling the API", async () => {
    await expect(reportsCommand(["summary", "--bogus"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("dies with the mapped error when a call fails", async () => {
    // All three list calls race via Promise.all — mock every one as failing so the
    // assertion doesn't depend on which of the three the runtime schedules first.
    mockFetch.mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "bad key", code: "UNAUTHORIZED" }),
    });
    await expect(reportsCommand(["summary"])).rejects.toThrow("exit:3");
  });
});
