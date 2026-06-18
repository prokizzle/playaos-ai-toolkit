import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resolveAuth } from "./auth.js";

const originalEnv = process.env;

beforeEach(() => {
  process.env = { ...originalEnv };
});

afterEach(() => {
  process.env = originalEnv;
});

describe("resolveAuth", () => {
  it("returns apiKey and baseUrl from env", () => {
    process.env.PLAYAOS_API_KEY = "pk_live_test123";
    process.env.PLAYAOS_API_URL = "https://mycampapi.playaos.app";
    const auth = resolveAuth();
    expect(auth.apiKey).toBe("pk_live_test123");
    expect(auth.baseUrl).toBe("https://mycampapi.playaos.app");
  });

  it("defaults baseUrl to https://api.playaos.app", () => {
    process.env.PLAYAOS_API_KEY = "pk_live_test123";
    delete process.env.PLAYAOS_API_URL;
    expect(resolveAuth().baseUrl).toBe("https://api.playaos.app");
  });

  it("trims trailing slashes from baseUrl", () => {
    process.env.PLAYAOS_API_KEY = "pk_live_test123";
    process.env.PLAYAOS_API_URL = "https://api.playaos.app/";
    expect(resolveAuth().baseUrl).toBe("https://api.playaos.app");
  });

  it("throws UsageError when PLAYAOS_API_KEY is missing", () => {
    delete process.env.PLAYAOS_API_KEY;
    expect(() => resolveAuth()).toThrow("PLAYAOS_API_KEY");
  });

  it("throws UsageError when PLAYAOS_API_KEY is whitespace-only", () => {
    process.env.PLAYAOS_API_KEY = "   ";
    expect(() => resolveAuth()).toThrow("PLAYAOS_API_KEY");
  });

  it("trims surrounding whitespace from the key", () => {
    process.env.PLAYAOS_API_KEY = "  pk_live_x  ";
    expect(resolveAuth().apiKey).toBe("pk_live_x");
  });

  it("redacts apiKey in JSON serialisation", () => {
    process.env.PLAYAOS_API_KEY = "pk_live_supersecret";
    const auth = resolveAuth();
    expect(JSON.stringify(auth)).not.toContain("supersecret");
  });
});
