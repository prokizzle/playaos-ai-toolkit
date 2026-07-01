import { describe, it, expect, vi, afterEach } from "vitest";
import { apiFetch, publicFetch, publicPost } from "./http.js";
import { ApiError } from "./errors.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

afterEach(() => {
  mockFetch.mockReset();
});

describe("apiFetch", () => {
  it("GETs the /api/v1 path with a Bearer header and returns JSON on 200", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [{ id: "1" }] });
    const result = await apiFetch({
      baseUrl: "https://api.playaos.app",
      apiKey: "pk_live_x",
      path: "/shifts",
    });
    expect(result).toEqual([{ id: "1" }]);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.playaos.app/api/v1/shifts",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer pk_live_x" }),
      }),
    );
  });

  it("appends query params, skipping undefined and false", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await apiFetch({
      baseUrl: "https://api.playaos.app",
      apiKey: "pk_live_x",
      path: "/applications",
      params: { status: "pending", year: 2025, publishedOnly: false, skip: undefined },
    });
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("status=pending");
    expect(url).toContain("year=2025");
    expect(url).not.toContain("publishedOnly");
    expect(url).not.toContain("skip");
  });

  it("skips NaN numeric params (e.g. a non-numeric --year)", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await apiFetch({
      baseUrl: "https://api.playaos.app",
      apiKey: "pk_live_x",
      path: "/applications",
      params: { year: Number.NaN, status: "pending" },
    });
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain("year");
    expect(url).not.toContain("NaN");
    expect(url).toContain("status=pending");
  });

  it("parses the Retry-After header into ApiError.retryAfter on 429", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      headers: new Headers({ "retry-after": "42" }),
      json: async () => ({ error: "slow down", code: "RATE_LIMITED" }),
    });
    await expect(
      apiFetch({ baseUrl: "https://api.playaos.app", apiKey: "pk_live_x", path: "/members" }),
    ).rejects.toMatchObject({ status: 429, retryAfter: 42 });
  });

  it("throws ApiError on a non-ok response, parsing {error,code}", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "bad key", code: "UNAUTHORIZED" }),
    });
    await expect(
      apiFetch({ baseUrl: "https://api.playaos.app", apiKey: "pk_live_x", path: "/shifts" }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("falls back to statusText/UNKNOWN when the error body is not JSON", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: async () => {
        throw new Error("not json");
      },
    });
    await expect(
      apiFetch({ baseUrl: "https://api.playaos.app", apiKey: "pk_live_x", path: "/org" }),
    ).rejects.toMatchObject({ status: 500, code: "UNKNOWN", message: "Internal Server Error" });
  });
});

describe("publicFetch", () => {
  it("GETs the /api/public path with NO Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ events: [] }) });
    const result = await publicFetch({ baseUrl: "https://api.playaos.app", path: "/playa/events" });
    expect(result).toEqual({ events: [] });
    // Called with a single argument — no options object, so no Bearer header.
    expect(mockFetch).toHaveBeenCalledWith("https://api.playaos.app/api/public/playa/events");
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("appends query params under /api/public", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ listings: [] }) });
    await publicFetch({
      baseUrl: "https://api.playaos.app",
      path: "/marketplace/listings",
      params: { category: "free", limit: 10, offset: undefined },
    });
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("/api/public/marketplace/listings");
    expect(url).toContain("category=free");
    expect(url).toContain("limit=10");
    expect(url).not.toContain("offset");
  });

  it("throws ApiError on a non-ok response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      headers: new Headers({ "retry-after": "30" }),
      json: async () => ({ error: "slow down", code: "RATE_LIMITED" }),
    });
    const err = await publicFetch({ baseUrl: "https://api.playaos.app", path: "/directory" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 429, retryAfter: 30 });
  });
});

describe("publicPost", () => {
  it("POSTs JSON to the /api/public path with a Bearer key", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "L1" }) });
    const result = await publicPost({
      baseUrl: "https://api.playaos.app",
      apiKey: "pk_user_x",
      path: "/marketplace/listings",
      body: { title: "Bike" },
    });
    expect(result).toEqual({ id: "L1" });
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.playaos.app/api/public/marketplace/listings");
    expect(opts.method).toBe("POST");
    expect(opts.headers).toMatchObject({ Authorization: "Bearer pk_user_x", "Content-Type": "application/json" });
    expect(JSON.parse(opts.body)).toEqual({ title: "Bike" });
  });

  it("throws ApiError on a non-ok response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "Invalid or revoked API key", code: "UNAUTHORIZED" }),
    });
    await expect(
      publicPost({ baseUrl: "https://api.playaos.app", apiKey: "pk_user_bad", path: "/packing/items", body: {} }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
