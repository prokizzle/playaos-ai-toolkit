import { describe, it, expect, vi, afterEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

let stdout = "";
vi.stubGlobal("process", {
  ...process,
  stdout: {
    write: (s: string) => {
      stdout += s;
    },
  },
  stderr: { write: () => {} },
  exit: (code: number) => {
    throw new Error(`exit:${code}`);
  },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  mockFetch.mockReset();
});

/** A @playaos/api-client Paginated<T> envelope response. */
function page(data: unknown[], nextCursor: string | null = null) {
  return { ok: true, json: async () => ({ data, nextCursor }) };
}

import { shiftsCommand } from "./shifts.js";

describe("shifts list", () => {
  it("fetches /api/v1/shifts and returns the envelope data", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "s1" }]));
    await shiftsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/shifts");
  });

  it("passes --published as publishedOnly=true", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await shiftsCommand(["list", "--published"]);
    expect(mockFetch.mock.calls[0][0]).toContain("publishedOnly=true");
  });

  it("passes --year, --from, --to as query params", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await shiftsCommand(["list", "--year", "2025", "--from", "2025-08-01", "--to", "2025-08-31"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("year=2025");
    expect(url).toContain("fromDate=2025-08-01");
    expect(url).toContain("toDate=2025-08-31");
  });

  it("filters --open client-side by open slots without sending openOnly (PLAYAAI-1: the API 500s on openOnly=true)", async () => {
    mockFetch.mockResolvedValueOnce(
      page([
        { id: "full", maxSlots: 2, shiftSignups: [{}, {}] },
        { id: "open", maxSlots: 2, shiftSignups: [{}] },
        { id: "unlimited", maxSlots: null, shiftSignups: [] },
      ]),
    );
    await shiftsCommand(["list", "--open"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("openOnly");
    const result = JSON.parse(stdout);
    expect(result.data.map((s: { id: string }) => s.id)).toEqual(["open", "unlimited"]);
  });

  it("does not filter shifts when --open is omitted", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "full", maxSlots: 1, shiftSignups: [{}] }]));
    await shiftsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
  });

  it("emits nextCursor and forwards --cursor and --limit for pagination", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "s2" }], "next-page-token"));
    await shiftsCommand(["list", "--cursor", "c-abc", "--limit", "25"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("cursor=c-abc");
    expect(url).toContain("limit=25");
    expect(JSON.parse(stdout).nextCursor).toBe("next-page-token");
  });

  it("skips a non-numeric --year rather than sending NaN", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await shiftsCommand(["list", "--year", "abc"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("year");
    expect(url).not.toContain("NaN");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(shiftsCommand(["create"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a valueless --year, without calling the API", async () => {
    await expect(shiftsCommand(["list", "--year"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
