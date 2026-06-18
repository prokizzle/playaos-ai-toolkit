import { describe, it, expect, vi, afterEach } from "vitest";
import { apiFetch } from "./http.js";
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
