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

import { applicationsCommand } from "./applications.js";

describe("applications list", () => {
  it("fetches /applications and returns the list", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [{ id: "a1", status: "pending" }] });
    await applicationsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/applications");
  });

  it("passes status as a query param", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await applicationsCommand(["list", "--status", "approved"]);
    expect(mockFetch.mock.calls[0][0]).toContain("status=approved");
  });

  it("passes year as a query param", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await applicationsCommand(["list", "--year", "2025"]);
    expect(mockFetch.mock.calls[0][0]).toContain("year=2025");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(applicationsCommand(["create"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a valueless --status, without calling the API", async () => {
    await expect(applicationsCommand(["list", "--status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
