import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiClientError } from "@playaos/api-client";
import { publicFetch, publicPost } from "./http.js";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

afterEach(() => {
  mockFetch.mockReset();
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

  it("throws ApiClientError on a non-ok response, carrying retryAfter from Retry-After", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      headers: new Headers({ "retry-after": "30" }),
      json: async () => ({ error: "slow down", code: "RATE_LIMITED" }),
    });
    const err = await publicFetch({ baseUrl: "https://api.playaos.app", path: "/directory" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 429, retryAfter: 30 });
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
    await expect(publicFetch({ baseUrl: "https://api.playaos.app", path: "/art" })).rejects.toMatchObject({
      status: 500,
      code: "UNKNOWN",
      message: "Internal Server Error",
    });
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

  it("throws ApiClientError on a non-ok response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "Invalid or revoked API key", code: "UNAUTHORIZED" }),
    });
    await expect(
      publicPost({ baseUrl: "https://api.playaos.app", apiKey: "pk_user_bad", path: "/packing/items", body: {} }),
    ).rejects.toBeInstanceOf(ApiClientError);
  });
});
