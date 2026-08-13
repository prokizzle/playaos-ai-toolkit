import { describe, it, expect, vi, afterEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const { spawnMock } = vi.hoisted(() => ({
  spawnMock: vi.fn((..._args: unknown[]) => ({ unref: vi.fn() })),
}));
vi.mock("node:child_process", () => ({ spawn: spawnMock }));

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
  env: {},
  platform: "linux",
});

afterEach(() => {
  stdout = "";
  mockFetch.mockReset();
  spawnMock.mockClear();
  (process as unknown as { env: Record<string, string> }).env = {};
});

import { setupCommand } from "./setup.js";

describe("setup", () => {
  it("prints both key-creation URLs and the tier table with no key configured", async () => {
    await setupCommand([]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data.org.keyUrl).toBe("https://app.playaos.app/orgs");
    expect(result.data.personal.keyUrl).toBe("https://playaos.app/dashboard/developer");
    expect(result.data.tierTable).toHaveLength(2);
    expect(result.data.opened).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("resolves the org-scoped URL when a valid camp key is configured", async () => {
    (process as unknown as { env: Record<string, string> }).env = {
      PLAYAOS_API_KEY: "pk_live_test",
      PLAYAOS_API_URL: "https://api.test",
    };
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "org_123", name: "Camp X" }) });
    await setupCommand([]);
    const result = JSON.parse(stdout);
    expect(result.data.org.keyUrl).toBe("https://app.playaos.app/orgs/org_123/developer");
    expect(result.data.org.name).toBe("Camp X");
  });

  it("falls back to the generic org URL when the configured camp key is invalid", async () => {
    (process as unknown as { env: Record<string, string> }).env = {
      PLAYAOS_API_KEY: "pk_live_bad",
      PLAYAOS_API_URL: "https://api.test",
    };
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "bad key", code: "UNAUTHORIZED" }),
    });
    await setupCommand([]);
    const result = JSON.parse(stdout);
    expect(result.data.org.keyUrl).toBe("https://app.playaos.app/orgs");
  });

  it("does not resolve an org URL from a personal key", async () => {
    (process as unknown as { env: Record<string, string> }).env = { PLAYAOS_API_KEY: "pk_user_abc" };
    await setupCommand([]);
    expect(mockFetch).not.toHaveBeenCalled();
    const result = JSON.parse(stdout);
    expect(result.data.org.keyUrl).toBe("https://app.playaos.app/orgs");
  });

  it("opens both URLs in the browser with --open", async () => {
    await setupCommand(["--open"]);
    expect(spawnMock).toHaveBeenCalledTimes(2);
    expect(spawnMock.mock.calls[0][0]).toBe("xdg-open");
    const result = JSON.parse(stdout);
    expect(result.data.opened).toBe(true);
  });

  it("exits 2 on a stray positional", async () => {
    await expect(setupCommand(["extra"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on an unknown flag", async () => {
    await expect(setupCommand(["--bogus"])).rejects.toThrow("exit:2");
  });
});
