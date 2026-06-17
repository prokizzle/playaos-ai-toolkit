# PlayaOS CLI + Skill Pack — M0 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the `playaos` CLI (read commands, manual `PLAYAOS_API_KEY` auth) and export a canonical SKILL.md to both OpenClaw and Hermes harnesses — the fully unblocked M0 milestone.

**Architecture:** Flat TypeScript package (`src/`) built with tsup into a single ESM binary. Commands call `@playaos/api-client` (`PlayaOSClient`) for members/dues/org and raw `fetch` for applications/shifts (not yet wrapped by the client). All output is `{ ok, data, nextCursor? }` JSON to stdout; errors are `{ ok, error }` JSON to stderr. Skill sources live in `skills/playaos/`; `build/` scripts export per-harness layouts to `dist/`.

**Tech Stack:** TypeScript 6, tsup 8, vitest 4, `node:util` `parseArgs`, `@playaos/api-client` 0.11.0, pnpm

---

## Reference

Design doc: `docs/plans/2026-06-16-playaos-openclaw-hermes-skill-design.md`

Key types from `@playaos/api-client`:
- `createClient(opts)` / `PlayaOSClient` — `opts.baseUrl`, `opts.apiKey`
- `ApiClientError` — `.status: number`, `.code: string`, `.message: string`
- Client methods: `client.members(params?)`, `client.member(id)`, `client.dues(params?)`, `client.org()`
- `GET /api/v1/applications` and `GET /api/v1/shifts` — not on client, call raw fetch

Exit codes: 0=ok, 1=generic/network, 2=usage/dry-run, 3=auth(401/403), 4=not-found(404), 5=rate-limit(429)

---

## Task 1: Repo scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsup.config.ts`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `.npmrc`

**Step 1: Create `package.json`**

```json
{
  "name": "@playaos/cli",
  "version": "0.1.0",
  "description": "PlayaOS CLI — operate your Burning Man camp from the terminal or an AI agent",
  "type": "module",
  "bin": {
    "playaos": "./dist/index.js"
  },
  "main": "./dist/index.js",
  "files": ["dist"],
  "scripts": {
    "dev": "tsup --watch",
    "build": "tsup",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "export:hermes": "tsx build/export-hermes.ts",
    "export:openclaw": "tsx build/export-openclaw.ts",
    "export": "pnpm export:hermes && pnpm export:openclaw"
  },
  "dependencies": {
    "@playaos/api-client": "0.11.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsup": "^8.5.1",
    "tsx": "^4.19.4",
    "typescript": "^6.0.3",
    "vitest": "^4.1.9"
  },
  "engines": {
    "node": ">=20"
  },
  "license": "MIT"
}
```

**Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 3: Create `tsup.config.ts`**

```ts
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  banner: {
    js: "#!/usr/bin/env node",
  },
});
```

**Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
  },
});
```

**Step 5: Create `.gitignore`**

```
node_modules/
dist/
dist-hermes/
dist-openclaw/
*.js.map
.env
.env.local
```

**Step 6: Create `.npmrc`**

```
shamefully-hoist=false
strict-peer-dependencies=false
```

**Step 7: Install deps**

```bash
pnpm install
```

Expected: `node_modules/` created, `@playaos/api-client` present.

**Step 8: Commit**

```bash
git init
git add package.json tsconfig.json tsup.config.ts vitest.config.ts .gitignore .npmrc pnpm-lock.yaml
git commit -m "chore: scaffold repo — tsup, vitest, @playaos/api-client"
```

---

## Task 2: Output and error layer

The single source of truth for JSON output shape and exit-code mapping.

**Files:**
- Create: `src/lib/output.ts`
- Create: `src/lib/output.test.ts`

**Step 1: Write failing tests**

Create `src/lib/output.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiClientError } from "@playaos/api-client";

// We test the pure mapError function; we can't easily test process.exit in unit tests
// so we export and test it separately from the side-effecting print functions.
import { mapError } from "./output.js";

describe("mapError", () => {
  it("maps 401 to auth exit 3", () => {
    const err = new ApiClientError(401, "UNAUTHORIZED", "bad key");
    const result = mapError(err);
    expect(result.exitCode).toBe(3);
    expect(result.body.error.code).toBe("auth");
    expect(result.body.error.status).toBe(401);
  });

  it("maps 403 to auth exit 3", () => {
    const err = new ApiClientError(403, "FORBIDDEN", "no access");
    expect(mapError(err).exitCode).toBe(3);
    expect(mapError(err).body.error.code).toBe("auth");
  });

  it("maps 404 to not_found exit 4", () => {
    const err = new ApiClientError(404, "NOT_FOUND", "missing");
    const result = mapError(err);
    expect(result.exitCode).toBe(4);
    expect(result.body.error.code).toBe("not_found");
  });

  it("maps 429 to rate_limit exit 5 with retryAfter", () => {
    const err = new ApiClientError(429, "RATE_LIMITED", "slow down. retry-after: 30");
    const result = mapError(err);
    expect(result.exitCode).toBe(5);
    expect(result.body.error.code).toBe("rate_limit");
  });

  it("maps network TypeError to generic exit 1", () => {
    const err = new TypeError("fetch failed");
    const result = mapError(err);
    expect(result.exitCode).toBe(1);
    expect(result.body.error.code).toBe("network");
  });

  it("maps unknown error to generic exit 1", () => {
    const err = new Error("something broke");
    const result = mapError(err);
    expect(result.exitCode).toBe(1);
    expect(result.body.error.code).toBe("api_error");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

Expected: FAIL — `Cannot find module './output.js'`

**Step 3: Implement `src/lib/output.ts`**

```ts
import { ApiClientError } from "@playaos/api-client";

export interface ErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
    status?: number;
    retryAfter?: number;
  };
}

export interface OkBody<T = unknown> {
  ok: true;
  data: T;
  nextCursor?: string | null;
}

export interface MappedError {
  exitCode: number;
  body: ErrorBody;
}

export function mapError(err: unknown): MappedError {
  if (err instanceof ApiClientError) {
    if (err.status === 401 || err.status === 403) {
      return {
        exitCode: 3,
        body: { ok: false, error: { code: "auth", message: err.message, status: err.status } },
      };
    }
    if (err.status === 404) {
      return {
        exitCode: 4,
        body: { ok: false, error: { code: "not_found", message: err.message, status: err.status } },
      };
    }
    if (err.status === 429) {
      // Extract retry-after if present in message (e.g. "retry-after: 30")
      const match = err.message.match(/retry-after:\s*(\d+)/i);
      const retryAfter = match ? parseInt(match[1], 10) : undefined;
      return {
        exitCode: 5,
        body: {
          ok: false,
          error: { code: "rate_limit", message: err.message, status: err.status, retryAfter },
        },
      };
    }
    return {
      exitCode: 1,
      body: { ok: false, error: { code: "api_error", message: err.message, status: err.status } },
    };
  }

  if (err instanceof TypeError && err.message.toLowerCase().includes("fetch")) {
    return {
      exitCode: 1,
      body: { ok: false, error: { code: "network", message: err.message } },
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  return {
    exitCode: 1,
    body: { ok: false, error: { code: "api_error", message } },
  };
}

export function printOk<T>(data: T, opts?: { nextCursor?: string | null }): void {
  const body: OkBody<T> = { ok: true, data };
  if (opts?.nextCursor !== undefined) body.nextCursor = opts.nextCursor;
  process.stdout.write(JSON.stringify(body) + "\n");
}

export function printError(err: unknown): number {
  const { exitCode, body } = mapError(err);
  process.stderr.write(JSON.stringify(body) + "\n");
  return exitCode;
}

export function die(err: unknown): never {
  process.exit(printError(err));
}

export function usageError(message: string): never {
  const body: ErrorBody = { ok: false, error: { code: "usage", message } };
  process.stderr.write(JSON.stringify(body) + "\n");
  process.exit(2);
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

Expected: PASS (6 tests)

**Step 5: Commit**

```bash
git add src/lib/output.ts src/lib/output.test.ts
git commit -m "feat: output and error mapping layer with exit codes"
```

---

## Task 3: Auth layer

Resolves `PLAYAOS_API_KEY` and `PLAYAOS_API_URL` from env, failing fast with a clear message.

**Files:**
- Create: `src/lib/auth.ts`
- Create: `src/lib/auth.test.ts`

**Step 1: Write failing tests**

Create `src/lib/auth.test.ts`:

```ts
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
    const auth = resolveAuth();
    expect(auth.baseUrl).toBe("https://api.playaos.app");
  });

  it("throws UsageError when PLAYAOS_API_KEY is missing", () => {
    delete process.env.PLAYAOS_API_KEY;
    expect(() => resolveAuth()).toThrow("PLAYAOS_API_KEY");
  });

  it("redacts apiKey in toString", () => {
    process.env.PLAYAOS_API_KEY = "pk_live_supersecret";
    const auth = resolveAuth();
    const str = JSON.stringify(auth);
    expect(str).not.toContain("supersecret");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

Expected: FAIL — `Cannot find module './auth.js'`

**Step 3: Implement `src/lib/auth.ts`**

```ts
export interface Auth {
  apiKey: string;
  baseUrl: string;
  toJSON(): { apiKey: string; baseUrl: string };
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export function resolveAuth(): Auth {
  const apiKey = process.env.PLAYAOS_API_KEY;
  if (!apiKey) {
    throw new UsageError(
      "PLAYAOS_API_KEY is not set. Set it to your pk_live_* key from the PlayaOS developer page, or run `playaos login`.",
    );
  }
  const baseUrl = process.env.PLAYAOS_API_URL ?? "https://api.playaos.app";
  return {
    apiKey,
    baseUrl,
    // Redact key from JSON serialisation so it never lands in error output
    toJSON() {
      return { apiKey: "pk_live_[redacted]", baseUrl };
    },
  };
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

Expected: PASS (4 tests)

**Step 5: Commit**

```bash
git add src/lib/auth.ts src/lib/auth.test.ts
git commit -m "feat: auth layer — resolve and redact PLAYAOS_API_KEY from env"
```

---

## Task 4: Client factory and raw-fetch helper

Builds `PlayaOSClient` from auth, plus a raw fetch helper for API endpoints not wrapped by the client (`/applications`, `/shifts`).

**Files:**
- Create: `src/lib/client.ts`
- Create: `src/lib/apifetch.ts`
- Create: `src/lib/apifetch.test.ts`

**Step 1: Create `src/lib/client.ts`**

No test needed — it's a one-liner factory.

```ts
import { createClient } from "@playaos/api-client";
import type { Auth } from "./auth.js";

export function buildClient(auth: Auth) {
  return createClient({ baseUrl: auth.baseUrl, apiKey: auth.apiKey });
}
```

**Step 2: Write failing test for `apifetch.ts`**

Create `src/lib/apifetch.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";
import { apiFetch } from "./apifetch.js";
import { ApiClientError } from "@playaos/api-client";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

afterEach(() => {
  mockFetch.mockReset();
});

describe("apiFetch", () => {
  it("GETs and returns JSON on 200", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: "1" }],
    });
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

  it("appends query params", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await apiFetch({
      baseUrl: "https://api.playaos.app",
      apiKey: "pk_live_x",
      path: "/applications",
      params: { status: "pending", limit: 10 },
    });
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("status=pending");
    expect(url).toContain("limit=10");
  });

  it("throws ApiClientError on non-ok response", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: "bad key" }),
    });
    await expect(
      apiFetch({ baseUrl: "https://api.playaos.app", apiKey: "pk_live_x", path: "/shifts" }),
    ).rejects.toBeInstanceOf(ApiClientError);
  });
});
```

**Step 3: Run test — verify it fails**

```bash
pnpm test
```

Expected: FAIL — `Cannot find module './apifetch.js'`

**Step 4: Implement `src/lib/apifetch.ts`**

```ts
import { ApiClientError } from "@playaos/api-client";

interface ApiFetchOptions {
  baseUrl: string;
  apiKey: string;
  path: string;
  params?: Record<string, string | number | boolean | undefined>;
}

export async function apiFetch<T = unknown>(opts: ApiFetchOptions): Promise<T> {
  const url = new URL(`${opts.baseUrl}/api/v1${opts.path}`);
  if (opts.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== false) url.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${opts.apiKey}` },
  });
  if (!res.ok) {
    let body: { error?: string; code?: string } = {};
    try {
      body = (await res.json()) as { error?: string; code?: string };
    } catch {
      // ignore parse failure
    }
    throw new ApiClientError(res.status, body.code ?? "UNKNOWN", body.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}
```

**Step 5: Run test — verify it passes**

```bash
pnpm test
```

Expected: PASS (3 tests)

**Step 6: Commit**

```bash
git add src/lib/client.ts src/lib/apifetch.ts src/lib/apifetch.test.ts
git commit -m "feat: client factory and raw API fetch helper"
```

---

## Task 5: `org get` command

Simplest command — one method call, no params.

**Files:**
- Create: `src/commands/org.ts`
- Create: `src/commands/org.test.ts`

**Step 1: Write failing tests**

Create `src/commands/org.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";

const mockOrg = vi.fn();
vi.mock("@playaos/api-client", () => ({
  createClient: vi.fn(() => ({ org: mockOrg })),
  ApiClientError: class ApiClientError extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

// Capture stdout/stderr
let stdout = "";
let stderr = "";
let exitCode: number | undefined;

vi.stubGlobal("process", {
  ...process,
  stdout: { write: (s: string) => { stdout += s; } },
  stderr: { write: (s: string) => { stderr += s; } },
  exit: (code: number) => { exitCode = code; throw new Error(`exit:${code}`); },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  exitCode = undefined;
  mockOrg.mockReset();
});

import { orgCommand } from "./org.js";

describe("org get", () => {
  it("prints org data as JSON on success", async () => {
    mockOrg.mockResolvedValueOnce({ id: "org-1", name: "Camp Test" });
    await orgCommand(["get"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data.name).toBe("Camp Test");
  });

  it("prints error JSON to stderr on ApiClientError", async () => {
    const { ApiClientError } = await import("@playaos/api-client");
    mockOrg.mockRejectedValueOnce(new ApiClientError(401, "UNAUTHORIZED", "bad key"));
    await expect(orgCommand(["get"])).rejects.toThrow("exit:3");
    const result = JSON.parse(stderr);
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe("auth");
  });

  it("exits 2 on unknown subcommand", async () => {
    await expect(orgCommand(["update"])).rejects.toThrow("exit:2");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

Expected: FAIL — `Cannot find module './org.js'`

**Step 3: Implement `src/commands/org.ts`**

```ts
import { buildClient } from "../lib/client.js";
import { resolveAuth } from "../lib/auth.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function orgCommand(args: string[]): Promise<void> {
  const [sub] = args;
  if (sub !== "get") usageError(`Unknown subcommand: org ${sub ?? ""}. Usage: playaos org get`);
  const auth = resolveAuth();
  const client = buildClient(auth);
  try {
    const data = await client.org();
    printOk(data);
  } catch (err) {
    die(err);
  }
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

Expected: PASS (3 tests)

**Step 5: Commit**

```bash
git add src/commands/org.ts src/commands/org.test.ts
git commit -m "feat: org get command"
```

---

## Task 6: `members` command

**Files:**
- Create: `src/commands/members.ts`
- Create: `src/commands/members.test.ts`

**Step 1: Write failing tests**

Create `src/commands/members.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";

const mockMembers = vi.fn();
const mockMember = vi.fn();
vi.mock("@playaos/api-client", () => ({
  createClient: vi.fn(() => ({ members: mockMembers, member: mockMember })),
  ApiClientError: class ApiClientError extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

let stdout = "";
let stderr = "";
vi.stubGlobal("process", {
  ...process,
  stdout: { write: (s: string) => { stdout += s; } },
  stderr: { write: (s: string) => { stderr += s; } },
  exit: (code: number) => { throw new Error(`exit:${code}`); },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  stderr = "";
  mockMembers.mockReset();
  mockMember.mockReset();
});

import { membersCommand } from "./members.js";

describe("members list", () => {
  it("returns member list", async () => {
    mockMembers.mockResolvedValueOnce([{ id: "m1", email: "a@b.com" }]);
    await membersCommand(["list"]);
    const result = JSON.parse(stdout);
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(1);
  });

  it("passes status filter", async () => {
    mockMembers.mockResolvedValueOnce([]);
    await membersCommand(["list", "--status", "active"]);
    expect(mockMembers).toHaveBeenCalledWith(expect.objectContaining({ status: "active" }));
  });

  it("passes limit and cursor", async () => {
    mockMembers.mockResolvedValueOnce([]);
    await membersCommand(["list", "--limit", "5", "--cursor", "abc"]);
    expect(mockMembers).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 5, cursor: "abc" }),
    );
  });
});

describe("members get", () => {
  it("returns a single member", async () => {
    mockMember.mockResolvedValueOnce({ id: "m1", email: "a@b.com" });
    await membersCommand(["get", "m1"]);
    expect(JSON.parse(stdout).data.id).toBe("m1");
  });

  it("exits 2 when id is missing", async () => {
    await expect(membersCommand(["get"])).rejects.toThrow("exit:2");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

Expected: FAIL

**Step 3: Implement `src/commands/members.ts`**

```ts
import { parseArgs } from "node:util";
import { buildClient } from "../lib/client.js";
import { resolveAuth } from "../lib/auth.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function membersCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  const auth = resolveAuth();
  const client = buildClient(auth);

  if (sub === "list") {
    const { values } = parseArgs({
      args: rest,
      options: {
        status: { type: "string" },
        role: { type: "string" },
        limit: { type: "string" },
        cursor: { type: "string" },
      },
      strict: false,
    });
    try {
      const data = await client.members({
        status: values.status as string | undefined,
        role: values.role as string | undefined,
        limit: values.limit ? parseInt(values.limit as string, 10) : undefined,
        cursor: values.cursor as string | undefined,
      });
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  if (sub === "get") {
    const id = rest[0];
    if (!id) usageError("Usage: playaos members get <id>");
    try {
      const data = await client.member(id);
      printOk(data);
    } catch (err) {
      die(err);
    }
    return;
  }

  usageError(`Unknown subcommand: members ${sub ?? ""}. Usage: playaos members list|get`);
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

Expected: PASS (5 tests)

**Step 5: Commit**

```bash
git add src/commands/members.ts src/commands/members.test.ts
git commit -m "feat: members list and get commands"
```

---

## Task 7: `dues` command

**Files:**
- Create: `src/commands/dues.ts`
- Create: `src/commands/dues.test.ts`

**Step 1: Write failing tests**

Create `src/commands/dues.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";

const mockDues = vi.fn();
vi.mock("@playaos/api-client", () => ({
  createClient: vi.fn(() => ({ dues: mockDues })),
  ApiClientError: class ApiClientError extends Error {
    constructor(
      public status: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

let stdout = "";
vi.stubGlobal("process", {
  ...process,
  stdout: { write: (s: string) => { stdout += s; } },
  stderr: { write: () => {} },
  exit: (code: number) => { throw new Error(`exit:${code}`); },
  env: { PLAYAOS_API_KEY: "pk_live_test" },
});

afterEach(() => {
  stdout = "";
  mockDues.mockReset();
});

import { duesCommand } from "./dues.js";

describe("dues list", () => {
  it("lists dues", async () => {
    mockDues.mockResolvedValueOnce([{ id: "d1", status: "unpaid" }]);
    await duesCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
  });

  it("passes status filter", async () => {
    mockDues.mockResolvedValueOnce([]);
    await duesCommand(["list", "--status", "unpaid"]);
    expect(mockDues).toHaveBeenCalledWith(expect.objectContaining({ status: "unpaid" }));
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

**Step 3: Implement `src/commands/dues.ts`**

```ts
import { parseArgs } from "node:util";
import { buildClient } from "../lib/client.js";
import { resolveAuth } from "../lib/auth.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function duesCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: dues ${sub ?? ""}. Usage: playaos dues list`);
  }
  const { values } = parseArgs({
    args: rest,
    options: {
      status: { type: "string" },
      limit: { type: "string" },
      cursor: { type: "string" },
    },
    strict: false,
  });
  const auth = resolveAuth();
  const client = buildClient(auth);
  try {
    const data = await client.dues({
      status: values.status as string | undefined,
      limit: values.limit ? parseInt(values.limit as string, 10) : undefined,
      cursor: values.cursor as string | undefined,
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

**Step 5: Commit**

```bash
git add src/commands/dues.ts src/commands/dues.test.ts
git commit -m "feat: dues list command"
```

---

## Task 8: `applications` command

Uses raw `apiFetch` (no client method for this endpoint).

**Files:**
- Create: `src/commands/applications.ts`
- Create: `src/commands/applications.test.ts`

**Step 1: Write failing tests**

Create `src/commands/applications.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

let stdout = "";
vi.stubGlobal("process", {
  ...process,
  stdout: { write: (s: string) => { stdout += s; } },
  stderr: { write: () => {} },
  exit: (code: number) => { throw new Error(`exit:${code}`); },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  mockFetch.mockReset();
});

import { applicationsCommand } from "./applications.js";

describe("applications list", () => {
  it("lists applications", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: "a1", status: "pending" }],
    });
    await applicationsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
  });

  it("passes status filter as query param", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await applicationsCommand(["list", "--status", "approved"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("status=approved");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

**Step 3: Implement `src/commands/applications.ts`**

```ts
import { parseArgs } from "node:util";
import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/apifetch.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function applicationsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: applications ${sub ?? ""}. Usage: playaos applications list`);
  }
  const { values } = parseArgs({
    args: rest,
    options: {
      status: { type: "string" },
      limit: { type: "string" },
      cursor: { type: "string" },
    },
    strict: false,
  });
  const auth = resolveAuth();
  try {
    const data = await apiFetch({
      baseUrl: auth.baseUrl,
      apiKey: auth.apiKey,
      path: "/applications",
      params: {
        status: values.status as string | undefined,
        limit: values.limit ? parseInt(values.limit as string, 10) : undefined,
        cursor: values.cursor as string | undefined,
      },
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

**Step 5: Commit**

```bash
git add src/commands/applications.ts src/commands/applications.test.ts
git commit -m "feat: applications list command"
```

---

## Task 9: `shifts` command

Same pattern as applications — direct fetch.

**Files:**
- Create: `src/commands/shifts.ts`
- Create: `src/commands/shifts.test.ts`

**Step 1: Write failing tests**

Create `src/commands/shifts.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

let stdout = "";
vi.stubGlobal("process", {
  ...process,
  stdout: { write: (s: string) => { stdout += s; } },
  stderr: { write: () => {} },
  exit: (code: number) => { throw new Error(`exit:${code}`); },
  env: { PLAYAOS_API_KEY: "pk_live_test", PLAYAOS_API_URL: "https://api.test" },
});

afterEach(() => {
  stdout = "";
  mockFetch.mockReset();
});

import { shiftsCommand } from "./shifts.js";

describe("shifts list", () => {
  it("lists shifts", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [{ id: "s1", type: "grill_master" }],
    });
    await shiftsCommand(["list"]);
    expect(JSON.parse(stdout).data).toHaveLength(1);
  });

  it("passes --open filter", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await shiftsCommand(["list", "--open"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("open=true");
  });

  it("passes --role filter", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => [] });
    await shiftsCommand(["list", "--role", "grill_master"]);
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain("role=grill_master");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

**Step 3: Implement `src/commands/shifts.ts`**

```ts
import { parseArgs } from "node:util";
import { resolveAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/apifetch.js";
import { printOk, die, usageError } from "../lib/output.js";

export async function shiftsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "list") {
    usageError(`Unknown subcommand: shifts ${sub ?? ""}. Usage: playaos shifts list`);
  }
  const { values } = parseArgs({
    args: rest,
    options: {
      role: { type: "string" },
      open: { type: "boolean" },
    },
    strict: false,
  });
  const auth = resolveAuth();
  try {
    const data = await apiFetch({
      baseUrl: auth.baseUrl,
      apiKey: auth.apiKey,
      path: "/shifts",
      params: {
        role: values.role as string | undefined,
        open: (values.open as boolean | undefined) ? true : undefined,
      },
    });
    printOk(data);
  } catch (err) {
    die(err);
  }
}
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

**Step 5: Commit**

```bash
git add src/commands/shifts.ts src/commands/shifts.test.ts
git commit -m "feat: shifts list command"
```

---

## Task 10: CLI entrypoint and router

**Files:**
- Create: `src/index.ts`
- Create: `src/index.test.ts`

**Step 1: Write failing tests**

Create `src/index.test.ts`:

```ts
import { describe, it, expect, vi } from "vitest";

const mockOrg = vi.fn();
const mockMembers = vi.fn();
const mockDues = vi.fn();
const mockApplications = vi.fn();
const mockShifts = vi.fn();

vi.mock("./commands/org.js", () => ({ orgCommand: mockOrg }));
vi.mock("./commands/members.js", () => ({ membersCommand: mockMembers }));
vi.mock("./commands/dues.js", () => ({ duesCommand: mockDues }));
vi.mock("./commands/applications.js", () => ({ applicationsCommand: mockApplications }));
vi.mock("./commands/shifts.js", () => ({ shiftsCommand: mockShifts }));

let stderr = "";
vi.stubGlobal("process", {
  ...process,
  argv: ["node", "playaos"],
  stderr: { write: (s: string) => { stderr += s; } },
  exit: (code: number) => { throw new Error(`exit:${code}`); },
});

import { route } from "./index.js";

describe("router", () => {
  it("routes org to orgCommand", async () => {
    mockOrg.mockResolvedValueOnce(undefined);
    await route(["org", "get"]);
    expect(mockOrg).toHaveBeenCalledWith(["get"]);
  });

  it("routes members to membersCommand", async () => {
    mockMembers.mockResolvedValueOnce(undefined);
    await route(["members", "list"]);
    expect(mockMembers).toHaveBeenCalledWith(["list"]);
  });

  it("exits 2 on unknown command", async () => {
    await expect(route(["bogus"])).rejects.toThrow("exit:2");
  });

  it("exits 2 with no args", async () => {
    await expect(route([])).rejects.toThrow("exit:2");
  });
});
```

**Step 2: Run test — verify it fails**

```bash
pnpm test
```

**Step 3: Implement `src/index.ts`**

```ts
import { orgCommand } from "./commands/org.js";
import { membersCommand } from "./commands/members.js";
import { duesCommand } from "./commands/dues.js";
import { applicationsCommand } from "./commands/applications.js";
import { shiftsCommand } from "./commands/shifts.js";
import { usageError } from "./lib/output.js";

const USAGE = `
playaos <command> [subcommand] [flags]

Commands:
  org get
  members list [--status] [--role] [--limit] [--cursor]
  members get <id>
  applications list [--status] [--limit] [--cursor]
  dues list [--status] [--limit] [--cursor]
  shifts list [--role] [--open]

Auth:
  Set PLAYAOS_API_KEY=pk_live_* (from playaos.app/developer)
  Set PLAYAOS_API_URL=https://... (default: https://api.playaos.app)
`.trim();

export async function route(args: string[]): Promise<void> {
  const [cmd, ...rest] = args;
  switch (cmd) {
    case "org":          return orgCommand(rest);
    case "members":      return membersCommand(rest);
    case "dues":         return duesCommand(rest);
    case "applications": return applicationsCommand(rest);
    case "shifts":       return shiftsCommand(rest);
    case "--help":
    case "-h":
    case "help":
      process.stdout.write(USAGE + "\n");
      return;
    default:
      usageError(
        cmd
          ? `Unknown command: ${cmd}\n\n${USAGE}`
          : `No command provided.\n\n${USAGE}`,
      );
  }
}

// Only run when executed directly
route(process.argv.slice(2)).catch(() => {
  // errors already printed and exit called by die()/usageError()
});
```

**Step 4: Run test — verify it passes**

```bash
pnpm test
```

**Step 5: Build and smoke-test**

```bash
pnpm build
node dist/index.js --help
```

Expected: prints usage block, exits 0.

**Step 6: Commit**

```bash
git add src/index.ts src/index.test.ts
git commit -m "feat: CLI entrypoint and command router"
```

---

## Task 11: Canonical SKILL.md

**Files:**
- Create: `skills/playaos/SKILL.md`
- Create: `skills/playaos/references/commands.md`

**Step 1: Create `skills/playaos/SKILL.md`**

```markdown
---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org info using the playaos CLI.
license: MIT
version: 0.1.0
metadata:
  category: productivity
  requires_env:
    - PLAYAOS_API_KEY
---

# PlayaOS

Use this skill to answer questions about camp membership, applications, dues,
and shifts, and to take camp admin actions via the `playaos` CLI.

## Setup

Install the CLI:

```sh
npm install -g @playaos/cli
```

Set your API key (from https://playaos.app/developer):

```sh
export PLAYAOS_API_KEY=pk_live_your_key_here
export PLAYAOS_API_URL=https://your-camp.api.playaos.app  # if not the default
```

## When to use

- User asks about member status, dues balance, shift assignments, or applications.
- User wants to approve/waitlist an applicant, sign a member up for a shift,
  collect dues, or send a camp announcement.
- Scheduled automation: nightly unpaid dues check, weekly open-shift fill.

## Core workflow

All commands output `{ "ok": true, "data": [...] }` JSON to stdout on success, or
`{ "ok": false, "error": { "code", "message", "status" } }` JSON to stderr on failure.

```sh
playaos members list --json          # list all members
playaos dues list --status unpaid    # find unpaid dues
playaos shifts list --open           # find open shifts
playaos org get                      # get camp info
```

For paginated results, `nextCursor` is included. Pass `--cursor <value>` on the
next call to page through:

```sh
playaos members list --limit 20 --cursor abc123
```

## Write safety

Write commands require `--yes` OR the env var `PLAYAOS_ALLOW_WRITES=1`.
Without one of these, the command prints the intended action and exits with code 2.
Always confirm with the user before running a write command.

## Error handling

| Exit code | Meaning | Action |
|-----------|---------|--------|
| 0 | Success | Parse stdout JSON |
| 1 | Network/API error | Surface to user |
| 2 | Usage/dry-run | Fix the command |
| 3 | Auth error | Check PLAYAOS_API_KEY or run `playaos login` |
| 4 | Not found | Verify the ID exists |
| 5 | Rate limit | Wait `error.retryAfter` seconds, retry once |

## See also

- `references/commands.md` — full command reference
- `references/recipes.md` — multi-step automation playbooks (coming in M1)
```

**Step 2: Create `skills/playaos/references/commands.md`**

```markdown
# PlayaOS CLI — Command Reference

## Global env vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PLAYAOS_API_KEY` | Yes | — | Bearer API key (`pk_live_*`) from the developer page |
| `PLAYAOS_API_URL` | No | `https://api.playaos.app` | Per-camp API base URL |
| `PLAYAOS_ALLOW_WRITES` | No | — | Set to `1` to enable write commands globally |

## Read commands

### `playaos org get`

Returns the camp org config (name, slug, settings).

```sh
playaos org get
```

### `playaos members list`

List camp members. All flags optional.

```sh
playaos members list [--status <status>] [--role <role>] [--limit <n>] [--cursor <cursor>]
```

### `playaos members get <id>`

Get a single member by ID.

```sh
playaos members get abc-123
```

### `playaos applications list`

List membership applications.

```sh
playaos applications list [--status draft|pending|approved|waitlisted|rejected|spam|lead] [--limit <n>] [--cursor <cursor>]
```

### `playaos dues list`

List dues records.

```sh
playaos dues list [--status unpaid|paid] [--limit <n>] [--cursor <cursor>]
```

### `playaos shifts list`

List shifts. `--open` filters to unfilled slots.

```sh
playaos shifts list [--role grill_master|batter_maker|fluffer|volunteer|...] [--open]
```

## Output format

Success:
```json
{ "ok": true, "data": <array or object>, "nextCursor": "<string or null>" }
```

Error (stderr):
```json
{ "ok": false, "error": { "code": "<string>", "message": "<string>", "status": <number> } }
```
```

**Step 3: Commit**

```bash
git add skills/
git commit -m "feat: canonical SKILL.md and commands reference"
```

---

## Task 12: Hermes exporter

Generates `dist/hermes/productivity/playaos/SKILL.md` by rewriting the frontmatter to the Hermes-specific subset.

**Files:**
- Create: `build/export-hermes.ts`

**Step 1: Implement `build/export-hermes.ts`**

```ts
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "skills/playaos/SKILL.md");
const OUT_DIR = join(ROOT, "dist/hermes/productivity/playaos");
const OUT = join(OUT_DIR, "SKILL.md");

function rewriteFrontmatter(src: string): string {
  // Replace the YAML frontmatter block with the Hermes subset
  const body = src.replace(/^---\n[\s\S]*?\n---\n/, "");
  const hermesHeader = `---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org info using the playaos CLI.
version: 0.1.0
license: MIT
category: productivity
requires_env:
  - PLAYAOS_API_KEY
---
`;
  return hermesHeader + body;
}

const src = readFileSync(SRC, "utf8");
const out = rewriteFrontmatter(src);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, out, "utf8");
console.log(`Hermes skill exported → ${OUT}`);
```

**Step 2: Run exporter**

```bash
pnpm export:hermes
```

Expected: `dist/hermes/productivity/playaos/SKILL.md` created with Hermes frontmatter.

**Step 3: Verify output**

```bash
head -10 dist/hermes/productivity/playaos/SKILL.md
```

Expected: starts with `---`, has `category: productivity`, no `metadata:` nesting.

**Step 4: Add dist to .gitignore, commit build script**

```bash
echo "dist/" >> .gitignore
git add build/export-hermes.ts .gitignore
git commit -m "feat: Hermes skill exporter"
```

---

## Task 13: OpenClaw exporter

**Files:**
- Create: `build/export-openclaw.ts`

**Step 1: Implement `build/export-openclaw.ts`**

```ts
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "skills/playaos/SKILL.md");
const OUT_DIR = join(ROOT, "dist/openclaw/playaos");
const OUT = join(OUT_DIR, "SKILL.md");

function rewriteFrontmatter(src: string): string {
  const body = src.replace(/^---\n[\s\S]*?\n---\n/, "");
  const openclawHeader = `---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org info using the playaos CLI.
version: 0.1.0
license: MIT
requires_env:
  - PLAYAOS_API_KEY
---
`;
  return openclawHeader + body;
}

const src = readFileSync(SRC, "utf8");
const out = rewriteFrontmatter(src);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, out, "utf8");
console.log(`OpenClaw skill exported → ${OUT}`);
```

**Step 2: Run exporter**

```bash
pnpm export:openclaw
```

Expected: `dist/openclaw/playaos/SKILL.md` created.

**Step 3: Commit**

```bash
git add build/export-openclaw.ts
git commit -m "feat: OpenClaw skill exporter"
```

---

## Task 14: Install scripts

**Files:**
- Create: `install/hermes.sh`
- Create: `install/openclaw.sh`

**Step 1: Create `install/hermes.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail

SKILL_SRC="$(cd "$(dirname "$0")/.." && pwd)/dist/hermes/productivity/playaos"
SKILL_DST="${HOME}/.hermes/skills/productivity/playaos"

if [ ! -d "$SKILL_SRC" ]; then
  echo "Error: dist not built. Run: pnpm export:hermes" >&2
  exit 1
fi

mkdir -p "$SKILL_DST"
cp -r "$SKILL_SRC/." "$SKILL_DST/"
echo "PlayaOS skill installed to $SKILL_DST"
echo "Run: hermes skills list | grep playaos"
```

**Step 2: Create `install/openclaw.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail

SKILL_SRC="$(cd "$(dirname "$0")/.." && pwd)/dist/openclaw/playaos"

if [ ! -d "$SKILL_SRC" ]; then
  echo "Error: dist not built. Run: pnpm export:openclaw" >&2
  exit 1
fi

echo "OpenClaw skill ready at: $SKILL_SRC"
echo "Install manually via your OpenClaw workspace skill directory,"
echo "or run: openclaw skills install $SKILL_SRC"
```

**Step 3: Make executable and commit**

```bash
chmod +x install/hermes.sh install/openclaw.sh
git add install/
git commit -m "feat: harness install scripts"
```

---

## Task 15: CI workflow

**Files:**
- Create: `.github/workflows/ci.yml`

**Step 1: Create `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4
        with:
          version: 9

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - run: pnpm typecheck

      - run: pnpm test

      - run: pnpm build

      - run: pnpm export
```

**Step 2: Commit**

```bash
mkdir -p .github/workflows
git add .github/
git commit -m "ci: typecheck, test, build, export on push"
```

---

## Task 16: Final smoke test

**Step 1: Full test run**

```bash
pnpm test
```

Expected: all tests pass.

**Step 2: Build CLI**

```bash
pnpm build
```

Expected: `dist/index.js` exists, starts with `#!/usr/bin/env node`.

**Step 3: Run exporters**

```bash
pnpm export
```

Expected: `dist/hermes/productivity/playaos/SKILL.md` and `dist/openclaw/playaos/SKILL.md` both created.

**Step 4: Smoke-test CLI**

```bash
node dist/index.js help
node dist/index.js members list 2>&1 | head -3   # should fail with auth error (exit 3) — no key set
PLAYAOS_API_KEY=pk_live_fake node dist/index.js members list 2>&1 | python3 -c "import sys,json; d=json.load(sys.stdin); assert d['ok']==False"
```

Expected: auth error with correct JSON shape.

**Step 5: Final commit**

```bash
git add -A
git commit -m "chore: M0 complete — CLI read commands + skill export for OpenClaw and Hermes"
```

---

## M0 complete

**What shipped:**
- `playaos` CLI binary: `org get`, `members list/get`, `dues list`, `applications list`, `shifts list`
- Manual `PLAYAOS_API_KEY` auth with redaction
- Structured JSON output contract + typed exit codes
- Canonical `skills/playaos/SKILL.md` + `references/commands.md`
- Hermes exporter → `dist/hermes/productivity/playaos/`
- OpenClaw exporter → `dist/openclaw/playaos/`
- Install scripts for both harnesses
- CI workflow

**Next: M1** — write commands (`applications update`, `shifts signup`, `dues collect`, `payments page`, `email send`) + `PLAYAOS_ALLOW_WRITES` gate + `references/recipes.md` automation playbooks.
