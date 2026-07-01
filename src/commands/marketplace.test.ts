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
  env: { PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockFetch.mockReset();
});

import { marketplaceCommand } from "./marketplace.js";

describe("marketplace search", () => {
  it("GETs /api/public/marketplace/listings with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search"]);
    expect(JSON.parse(stdout).ok).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/marketplace/listings");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("passes category, q, limit, and offset as query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search", "--category", "for_sale", "--q", "bike", "--limit", "10", "--offset", "20"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("category=for_sale");
    expect(url).toContain("q=bike");
    expect(url).toContain("limit=10");
    expect(url).toContain("offset=20");
  });

  it("drops a non-numeric --limit rather than sending NaN", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search", "--limit", "abc"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("limit");
    expect(url).not.toContain("NaN");
  });

  it("exits 2 on a valueless flag, without calling the API", async () => {
    await expect(marketplaceCommand(["search", "--category"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on an unknown subcommand (e.g. list)", async () => {
    await expect(marketplaceCommand(["list"])).rejects.toThrow("exit:2");
  });
});
