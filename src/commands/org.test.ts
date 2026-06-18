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
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockFetch.mockReset();
});

import { orgCommand } from "./org.js";

describe("org get", () => {
  it("fetches /org and prints data as JSON on success", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "org-1", name: "Camp Test" }) });
    await orgCommand(["get"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data.name).toBe("Camp Test");
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/org");
  });

  it("prints error JSON to stderr and exits 3 on 401", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "bad key", code: "UNAUTHORIZED" }),
    });
    await expect(orgCommand(["get"])).rejects.toThrow("exit:3");
    const result = JSON.parse(stderr);
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe("auth");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(orgCommand(["update"])).rejects.toThrow("exit:2");
  });

  it("exits 2 when no subcommand is given", async () => {
    await expect(orgCommand([])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a stray positional after get, without calling the API", async () => {
    await expect(orgCommand(["get", "extra"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
