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

import { directoryCommand } from "./directory.js";

describe("directory list", () => {
  it("GETs /api/public/directory with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ camps: [] }) });
    await directoryCommand(["list"]);
    expect(JSON.parse(stdout).ok).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/directory");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("passes community and q as query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ camps: [] }) });
    await directoryCommand(["list", "--community", "brc", "--q", "waffle"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("community=brc");
    expect(url).toContain("q=waffle");
  });

  it("exits 2 on a valueless flag, without calling the API", async () => {
    await expect(directoryCommand(["list", "--community"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on an unknown subcommand", async () => {
    await expect(directoryCommand(["search"])).rejects.toThrow("exit:2");
  });
});
