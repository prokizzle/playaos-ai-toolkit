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

import { paymentsCommand } from "./payments.js";

describe("payments page", () => {
  it("POSTs the memberId and prints the payment page response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ provider: "givebutter", url: "https://pay.example/x", modalSupported: true }),
    });
    await paymentsCommand(["page", "member-1"]);
    const result = JSON.parse(stdout);
    expect(result.data.provider).toBe("givebutter");
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.test/api/v1/payments/page");
    expect(opts.headers.Authorization).toBe("Bearer pk_live_test");
    expect(JSON.parse(opts.body)).toEqual({ memberId: "member-1", duesCollectionId: undefined });
  });

  it("includes --dues-collection in the body when given", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    await paymentsCommand(["page", "member-1", "--dues-collection", "dc-1"]);
    const [, opts] = mockFetch.mock.calls[0];
    expect(JSON.parse(opts.body).duesCollectionId).toBe("dc-1");
  });

  it("exits 2 when no memberId is given, without calling the API", async () => {
    await expect(paymentsCommand(["page"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a flag-like token as the positional, without calling the API", async () => {
    await expect(paymentsCommand(["page", "--help"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(paymentsCommand(["list"])).rejects.toThrow("exit:2");
  });
});
