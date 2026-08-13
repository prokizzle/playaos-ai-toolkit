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
  env: {},
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockFetch.mockReset();
  (process as unknown as { env: Record<string, string> }).env = {};
});

import { authCommand } from "./auth.js";

describe("auth test", () => {
  it("exits 2 when no key is configured at all", async () => {
    await expect(authCommand(["test"])).rejects.toThrow("exit:2");
  });

  it("reports a valid camp key with org scope, exit 0", async () => {
    (process as unknown as { env: Record<string, string> }).env = {
      PLAYAOS_API_KEY: "pk_live_test",
      PLAYAOS_API_URL: "https://api.test",
    };
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "org_1", name: "Camp X", slug: "camp-x" }),
    });
    await authCommand(["test"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data.camp.valid).toBe(true);
    expect(result.data.camp.tier).toBe("live");
    expect(result.data.camp.org.name).toBe("Camp X");
  });

  it("reports a format-valid personal key without a live scope check, exit 0", async () => {
    (process as unknown as { env: Record<string, string> }).env = { PLAYAOS_USER_KEY: "pk_user_abc" };
    await authCommand(["test"]);
    expect(mockFetch).not.toHaveBeenCalled();
    const result = JSON.parse(stdout);
    expect(result.data.personal.valid).toBe(true);
    expect(result.data.personal.tier).toBe("user");
  });

  it("reports a tier-mismatched camp key as invalid without calling the API", async () => {
    (process as unknown as { env: Record<string, string> }).env = { PLAYAOS_API_KEY: "pk_user_abc" };
    await expect(authCommand(["test"])).rejects.toThrow("exit:3");
    expect(mockFetch).not.toHaveBeenCalled();
    const result = JSON.parse(stderr);
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe("auth");
  });

  it("exits 3 when the only configured camp key fails against the live API", async () => {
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
    await expect(authCommand(["test"])).rejects.toThrow("exit:3");
  });

  it("succeeds when the camp key is valid even if the personal key is tier-mismatched", async () => {
    (process as unknown as { env: Record<string, string> }).env = {
      PLAYAOS_API_KEY: "pk_live_test",
      PLAYAOS_API_URL: "https://api.test",
      PLAYAOS_USER_KEY: "pk_live_wrong_slot",
    };
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "org_1", name: "Camp X", slug: "camp-x" }),
    });
    await authCommand(["test"]);
    const result = JSON.parse(stdout);
    expect(result.data.camp.valid).toBe(true);
    expect(result.data.personal.valid).toBe(false);
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(authCommand(["bogus"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a stray positional after test", async () => {
    await expect(authCommand(["test", "extra"])).rejects.toThrow("exit:2");
  });
});
