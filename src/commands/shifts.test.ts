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

import { shiftsCommand } from "./shifts.js";

describe("shifts list", () => {
  it("fetches /shifts and returns the list", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [{ id: "s1", maxSlots: 3, shiftSignups: [] }] });
    await shiftsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/shifts");
  });

  it("passes --published as publishedOnly=true", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await shiftsCommand(["list", "--published"]);
    expect(mockFetch.mock.calls[0][0]).toContain("publishedOnly=true");
  });

  it("passes --year, --from, --to as query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await shiftsCommand(["list", "--year", "2025", "--from", "2025-08-01", "--to", "2025-08-31"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("year=2025");
    expect(url).toContain("fromDate=2025-08-01");
    expect(url).toContain("toDate=2025-08-31");
  });

  it("filters to shifts with open slots client-side with --open (not sent to server)", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [
        { id: "full", maxSlots: 2, shiftSignups: [{ id: "x" }, { id: "y" }] },
        { id: "open", maxSlots: 3, shiftSignups: [{ id: "z" }] },
        { id: "nomax", maxSlots: null, shiftSignups: [{ id: "a" }] },
      ],
    });
    await shiftsCommand(["list", "--open"]);
    const ids = JSON.parse(stdout).data.map((s: { id: string }) => s.id);
    expect(ids).toContain("open");
    expect(ids).toContain("nomax");
    expect(ids).not.toContain("full");
    expect(mockFetch.mock.calls[0][0]).not.toContain("open");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(shiftsCommand(["create"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a valueless --year, without calling the API", async () => {
    await expect(shiftsCommand(["list", "--year"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
