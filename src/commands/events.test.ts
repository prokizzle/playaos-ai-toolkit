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
  // No PLAYAOS_API_KEY on purpose: public commands must work without one.
  env: { PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockFetch.mockReset();
});

import { eventsCommand } from "./events.js";

describe("events list", () => {
  it("GETs /api/public/playa/events with no Authorization header", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ events: [{ uid: "e1" }] }) });
    await eventsCommand(["list"]);
    expect(JSON.parse(stdout).ok).toBe(true);
    expect(JSON.parse(stdout).data.events).toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://api.test/api/public/playa/events");
    // Public: no second fetch arg, so no Authorization header.
    expect(mockFetch.mock.calls[0][1]).toBeUndefined();
  });

  it("exits 2 on an unknown subcommand, without calling the API", async () => {
    await expect(eventsCommand(["frobnicate"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("exits 2 on a stray flag, without calling the API", async () => {
    await expect(eventsCommand(["list", "--year", "2025"])).rejects.toThrow("exit:2");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
