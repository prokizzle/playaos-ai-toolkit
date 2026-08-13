import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  resolveAuth,
  resolveUserAuth,
  detectKeyTier,
  ORG_DEVELOPER_URL,
  USER_DEVELOPER_URL,
} from "./auth.js";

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

  it("includes the org developer URL when PLAYAOS_API_KEY is missing", () => {
    delete process.env.PLAYAOS_API_KEY;
    expect(() => resolveAuth()).toThrow(ORG_DEVELOPER_URL);
  });

  it("throws a tier-mismatch error when PLAYAOS_API_KEY is a personal key", () => {
    process.env.PLAYAOS_API_KEY = "pk_user_oops";
    expect(() => resolveAuth()).toThrow(/personal key/);
    expect(() => resolveAuth()).toThrow(ORG_DEVELOPER_URL);
  });

  it("accepts a pk_test_ key", () => {
    process.env.PLAYAOS_API_KEY = "pk_test_x";
    expect(resolveAuth().apiKey).toBe("pk_test_x");
  });
});

describe("detectKeyTier", () => {
  it("classifies each known prefix", () => {
    expect(detectKeyTier("pk_live_abc")).toBe("live");
    expect(detectKeyTier("pk_test_abc")).toBe("test");
    expect(detectKeyTier("pk_user_abc")).toBe("user");
  });

  it("returns unknown for an unrecognized prefix", () => {
    expect(detectKeyTier("sk_whatever")).toBe("unknown");
    expect(detectKeyTier("")).toBe("unknown");
  });
});

describe("resolveUserAuth", () => {
  it("returns the personal key from PLAYAOS_USER_KEY (not PLAYAOS_API_KEY)", () => {
    process.env.PLAYAOS_USER_KEY = "pk_user_abc123";
    process.env.PLAYAOS_API_KEY = "pk_live_camp";
    const auth = resolveUserAuth();
    expect(auth.apiKey).toBe("pk_user_abc123");
    expect(auth.baseUrl).toBe("https://api.playaos.app");
  });

  it("throws UsageError when PLAYAOS_USER_KEY is missing", () => {
    delete process.env.PLAYAOS_USER_KEY;
    expect(() => resolveUserAuth()).toThrow("PLAYAOS_USER_KEY");
  });

  it("redacts the pk_user_ key in JSON serialisation, keeping only the prefix", () => {
    process.env.PLAYAOS_USER_KEY = "pk_user_supersecret";
    const json = JSON.stringify(resolveUserAuth());
    expect(json).not.toContain("supersecret");
    expect(json).toContain("pk_user_");
  });

  it("includes the personal developer URL when PLAYAOS_USER_KEY is missing", () => {
    delete process.env.PLAYAOS_USER_KEY;
    expect(() => resolveUserAuth()).toThrow(USER_DEVELOPER_URL);
  });

  it("throws a tier-mismatch error when PLAYAOS_USER_KEY is an org key", () => {
    process.env.PLAYAOS_USER_KEY = "pk_live_oops";
    expect(() => resolveUserAuth()).toThrow(/org key/);
    expect(() => resolveUserAuth()).toThrow(USER_DEVELOPER_URL);
  });
});
