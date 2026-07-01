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
  env: { PLAYAOS_API_URL: "https://api.test", PLAYAOS_USER_KEY: "pk_user_test" },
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
});

describe("packing catalog", () => {
  it("GETs /api/public/packing/catalog with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ items: [] }) });
    await packingCommand(["catalog"]);
    expect(JSON.parse(stdout).ok).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/packing/catalog");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("passes the category filter", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ items: [] }) });
    await packingCommand(["catalog", "--category", "Health"]);
    expect(mockFetch.mock.calls[0][0]).toContain("category=Health");
  });
});

describe("packing vote", () => {
  it("POSTs a downvote as the account with a Bearer key", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    await packingCommand(["vote", "--item", "11111111-1111-4111-8111-111111111111", "--down"]);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.test/api/public/packing/catalog/vote");
    expect(opts.method).toBe("POST");
    expect(opts.headers.Authorization).toBe("Bearer pk_user_test");
    expect(JSON.parse(opts.body)).toEqual({ catalogItemId: "11111111-1111-4111-8111-111111111111", value: -1 });
  });

  it("maps --up to value 1", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
    await packingCommand(["vote", "--item", "11111111-1111-4111-8111-111111111111", "--up"]);
    expect(JSON.parse(mockFetch.mock.calls[0][1].body).value).toBe(1);
  });

  it("exits 2 when neither --up nor --down is given, without calling the API", async () => {
    await expect(packingCommand(["vote", "--item", "abc"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 when both --up and --down are given, without calling the API", async () => {
    await expect(packingCommand(["vote", "--item", "abc", "--up", "--down"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 when --item is missing, without calling the API", async () => {
    await expect(packingCommand(["vote", "--up"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("packing add", () => {
  it("POSTs a personal item as the account (default qty omitted)", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "I1" }) });
    await packingCommand(["add", "--name", "Tent", "--category", "Shelter"]);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.test/api/public/packing/items");
    expect(opts.headers.Authorization).toBe("Bearer pk_user_test");
    expect(JSON.parse(opts.body)).toEqual({ name: "Tent", category: "Shelter" });
  });

  it("includes qty when provided", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "I2" }) });
    await packingCommand(["add", "--name", "Water", "--category", "Health", "--qty", "5"]);
    expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ name: "Water", category: "Health", qty: 5 });
  });

  it("exits 2 when --name is missing, without calling the API", async () => {
    await expect(packingCommand(["add", "--category", "Shelter"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a non-positive --qty, without calling the API", async () => {
    await expect(packingCommand(["add", "--name", "x", "--category", "y", "--qty", "0"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a decimal --qty (no silent truncation), without calling the API", async () => {
    await expect(packingCommand(["add", "--name", "x", "--category", "y", "--qty", "1.5"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("packing (unknown subcommand)", () => {
  it("exits 2", async () => {
    await expect(packingCommand(["fetch"])).rejects.toThrow("exit:2");
  });
});
