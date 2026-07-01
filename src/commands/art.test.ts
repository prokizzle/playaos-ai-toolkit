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

import { artCommand } from "./art.js";

describe("art list", () => {
  it("GETs /api/public/playa/art with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ art: [{ uid: "a1" }] }) });
    await artCommand(["list"]);
    expect(JSON.parse(stdout).data.art).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/playa/art");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("exits 2 on an unknown subcommand, without calling the API", async () => {
    await expect(artCommand(["get"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
