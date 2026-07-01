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

import { packingCommand } from "./packing.js";

describe("packing list", () => {
  it("GETs /api/public/packing-list with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ categories: [{ name: "Shelter" }] }) });
    await packingCommand(["list"]);
    expect(JSON.parse(stdout).data.categories).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/packing-list");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("exits 2 on an unknown subcommand, without calling the API", async () => {
    await expect(packingCommand(["fetch"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
