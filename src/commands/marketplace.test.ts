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

import { marketplaceCommand } from "./marketplace.js";

describe("marketplace search", () => {
  it("GETs /api/public/marketplace/listings with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search"]);
    expect(JSON.parse(stdout).ok).toBe(true);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/marketplace/listings");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("passes category, q, limit, and offset as query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search", "--category", "for_sale", "--q", "bike", "--limit", "10", "--offset", "20"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("category=for_sale");
    expect(url).toContain("q=bike");
    expect(url).toContain("limit=10");
    expect(url).toContain("offset=20");
  });

  it("drops a non-numeric --limit rather than sending NaN", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await marketplaceCommand(["search", "--limit", "abc"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("limit");
    expect(url).not.toContain("NaN");
  });

  it("exits 2 on a valueless flag, without calling the API", async () => {
    await expect(marketplaceCommand(["search", "--category"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on an unknown subcommand (e.g. list)", async () => {
    await expect(marketplaceCommand(["list"])).rejects.toThrow("exit:2");
  });
});

describe("marketplace post", () => {
  it("POSTs a listing as the account with a Bearer key", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "L1" }) });
    await marketplaceCommand([
      "post",
      "--category",
      "free",
      "--title",
      "Free bike",
      "--body",
      "Come get it",
      "--reply-email",
      "me@example.com",
      "--price",
      "0",
      "--location",
      "3:00 & C",
    ]);
    expect(JSON.parse(stdout).data.id).toBe("L1");
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.test/api/public/marketplace/listings");
    expect(opts.method).toBe("POST");
    expect(opts.headers.Authorization).toBe("Bearer pk_user_test");
    expect(JSON.parse(opts.body)).toEqual({
      category: "free",
      title: "Free bike",
      body: "Come get it",
      replyEmail: "me@example.com",
      price: 0,
      location: "3:00 & C",
    });
  });

  it("omits optional fields when not provided", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "L2" }) });
    await marketplaceCommand([
      "post",
      "--category",
      "for_sale",
      "--title",
      "Bike",
      "--body",
      "$50",
      "--reply-email",
      "me@example.com",
    ]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body).not.toHaveProperty("price");
    expect(body).not.toHaveProperty("location");
    expect(body).not.toHaveProperty("subcategory");
  });

  it("exits 2 when a required flag is missing, without calling the API", async () => {
    await expect(marketplaceCommand(["post", "--category", "free", "--title", "x"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a decimal --price (no silent truncation), without calling the API", async () => {
    await expect(
      marketplaceCommand([
        "post",
        "--category",
        "for_sale",
        "--title",
        "x",
        "--body",
        "y",
        "--reply-email",
        "a@b.com",
        "--price",
        "1.5",
      ]),
    ).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a non-integer --price, without calling the API", async () => {
    await expect(
      marketplaceCommand([
        "post",
        "--category",
        "free",
        "--title",
        "x",
        "--body",
        "y",
        "--reply-email",
        "a@b.com",
        "--price",
        "cheap",
      ]),
    ).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
