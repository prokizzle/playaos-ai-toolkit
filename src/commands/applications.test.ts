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

import { applicationsCommand } from "./applications.js";

describe("applications list", () => {
  it("fetches /api/v1/applications and returns the envelope data", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "a1", status: "pending" }]));
    await applicationsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/applications");
  });

  it("passes --status and --year as query params", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await applicationsCommand(["list", "--status", "approved", "--year", "2025"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("status=approved");
    expect(url).toContain("year=2025");
  });

  it("emits nextCursor and forwards --cursor and --limit for pagination (PLA-779)", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "a2" }], "next-page-token"));
    await applicationsCommand(["list", "--cursor", "c-abc", "--limit", "25"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("cursor=c-abc");
    expect(url).toContain("limit=25");
    expect(JSON.parse(stdout).nextCursor).toBe("next-page-token");
  });

  it("skips a non-numeric --year rather than sending NaN", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await applicationsCommand(["list", "--year", "abc"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("year");
    expect(url).not.toContain("NaN");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(applicationsCommand(["create"])).rejects.toThrow("exit:2");
  });

  it("exits 2 (usage) on a valueless --status, without crashing or calling the API", async () => {
    await expect(applicationsCommand(["list", "--status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
