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

import { commitmentsCommand } from "./commitments.js";

describe("commitments list", () => {
  it("fetches the embed commitments endpoint via X-Camp-Key and prints the bare array", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ commitments: [{ id: "c1", name: "meat" }] }),
    });
    await commitmentsCommand(["list"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data).toEqual([{ id: "c1", name: "meat" }]);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.test/api/embed/v1/commitments?camp_key=pk_live_test");
    expect(opts.headers["X-Camp-Key"]).toBe("pk_live_test");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(commitmentsCommand(["create"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a stray positional, without calling the API", async () => {
    await expect(commitmentsCommand(["list", "extra"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
