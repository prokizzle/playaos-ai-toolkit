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

const orgResponse = { ok: true, json: async () => ({ id: "org_1", name: "Camp X" }) };

import { waiversCommand } from "./waivers.js";

describe("waivers active", () => {
  it("resolves orgId via org.get() then fetches the active waiver via X-Camp-Key", async () => {
    mockFetch
      .mockResolvedValueOnce(orgResponse)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "w1", name: "2026 Waiver" }) });
    await waiversCommand(["active"]);
    const result = JSON.parse(stdout);
    expect(result.data.id).toBe("w1");
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/v1/org");
    const [url, opts] = mockFetch.mock.calls[1];
    expect(url).toContain("/api/embed/v1/waivers/org_1/active");
    expect(url).toContain("camp_key=pk_live_test");
    expect(opts.headers["X-Camp-Key"]).toBe("pk_live_test");
  });

  it("exits 2 on a stray positional, without calling the API", async () => {
    await expect(waiversCommand(["active", "extra"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("waivers status", () => {
  it("resolves orgId then fetches status scoped to --application", async () => {
    mockFetch
      .mockResolvedValueOnce(orgResponse)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ waiverId: "w1", signed: true, signedAt: null, signatureId: null, version: 1 }) });
    await waiversCommand(["status", "--application", "app-1"]);
    const result = JSON.parse(stdout);
    expect(result.data.signed).toBe(true);
    const [url] = mockFetch.mock.calls[1];
    expect(url).toContain("/api/embed/v1/waivers/org_1/status");
    expect(url).toContain("applicationId=app-1");
  });

  it("exits 2 when --application is missing, without calling the API", async () => {
    await expect(waiversCommand(["status"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("waivers signed-pdf", () => {
  it("resolves orgId then fetches the signed PDF URL for the given signatureId", async () => {
    mockFetch
      .mockResolvedValueOnce(orgResponse)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ url: "https://files.example/sig-1.pdf" }) });
    await waiversCommand(["signed-pdf", "sig-1"]);
    const result = JSON.parse(stdout);
    expect(result.data.url).toBe("https://files.example/sig-1.pdf");
    const [url, opts] = mockFetch.mock.calls[1];
    expect(url).toBe("https://api.test/api/embed/v1/waivers/org_1/signatures/sig-1/pdf?camp_key=pk_live_test");
    expect(opts.headers["X-Camp-Key"]).toBe("pk_live_test");
  });

  it("includes --application in the query when given", async () => {
    mockFetch
      .mockResolvedValueOnce(orgResponse)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ url: "https://files.example/sig-1.pdf" }) });
    await waiversCommand(["signed-pdf", "sig-1", "--application", "app-1"]);
    const [url] = mockFetch.mock.calls[1];
    expect(url).toContain("applicationId=app-1");
  });

  it("exits 2 when no signatureId is given, without calling the API", async () => {
    await expect(waiversCommand(["signed-pdf"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a flag-like token as the positional, without calling the API", async () => {
    await expect(waiversCommand(["signed-pdf", "--help"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("waivers (unknown subcommand)", () => {
  it("exits 2", async () => {
    await expect(waiversCommand(["sign"])).rejects.toThrow("exit:2");
  });
});
