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

/** A @playaos/api-client Paginated<T> envelope response. */
function page(data: unknown[], nextCursor: string | null = null) {
  return { ok: true, json: async () => ({ data, nextCursor }) };
}

import { membersCommand } from "./members.js";

describe("members list", () => {
  it("fetches /api/v1/members and returns the envelope data", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "m1", email: "a@b.com" }]));
    await membersCommand(["list"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/members");
  });

  it("passes status and role filters as query params", async () => {
    mockFetch.mockResolvedValueOnce(page([]));
    await membersCommand(["list", "--status", "active", "--role", "admin"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("status=active");
    expect(url).toContain("role=admin");
  });

  it("emits nextCursor and forwards --cursor and --limit for pagination (PLA-779)", async () => {
    mockFetch.mockResolvedValueOnce(page([{ id: "m2" }], "next-page-token"));
    await membersCommand(["list", "--cursor", "c-abc", "--limit", "25"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("cursor=c-abc");
    expect(url).toContain("limit=25");
    expect(JSON.parse(stdout).nextCursor).toBe("next-page-token");
  });
});

describe("members get", () => {
  it("fetches a single member by id", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "m1" }) });
    await membersCommand(["get", "m1"]);
    expect(JSON.parse(stdout).data.id).toBe("m1");
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/members/m1");
  });

  it("url-encodes the id", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "a b" }) });
    await membersCommand(["get", "a b"]);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/members/a%20b");
  });

  it("exits 2 when id is missing", async () => {
    await expect(membersCommand(["get"])).rejects.toThrow("exit:2");
  });

  it("exits 2 on a stray positional after the id, without calling the API", async () => {
    await expect(membersCommand(["get", "m1", "extra"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a flag-like token instead of treating it as an id, without calling the API", async () => {
    await expect(membersCommand(["get", "--help"])).rejects.toThrow("exit:2");
    await expect(membersCommand(["get", "--role", "admin"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("members (unknown subcommand)", () => {
  it("exits 2", async () => {
    await expect(membersCommand(["frobnicate"])).rejects.toThrow("exit:2");
  });
});

describe("members list (malformed flags)", () => {
  it("exits 2 on a valueless --status, without calling the API", async () => {
    await expect(membersCommand(["list", "--status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
