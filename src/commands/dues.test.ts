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

import { duesCommand } from "./dues.js";

describe("dues list", () => {
  it("fetches /dues and returns the rows", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [{ userId: "u1", paymentStatus: "unpaid" }] });
    await duesCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/dues");
  });

  it("passes --user as userId and --year as query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await duesCommand(["list", "--user", "u-123", "--year", "2025"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("userId=u-123");
    expect(url).toContain("year=2025");
  });

  it("filters by paymentStatus client-side with --status (case-insensitive), not sent to server", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { userId: "u1", paymentStatus: "unpaid" },
        { userId: "u2", paymentStatus: "paid" },
        { userId: "u3", paymentStatus: "UNPAID" },
      ],
    });
    await duesCommand(["list", "--status", "unpaid"]);
    const data = JSON.parse(stdout).data;
    expect(data).toHaveLength(2);
    expect(data.every((r: { paymentStatus: string }) => r.paymentStatus.toLowerCase() === "unpaid")).toBe(true);
    expect(mockFetch.mock.calls[0][0]).not.toContain("status");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(duesCommand(["pay"])).rejects.toThrow("exit:2");
  });

  it("exits 2 (usage) on a valueless --status, without crashing or calling the API", async () => {
    await expect(duesCommand(["list", "--status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
