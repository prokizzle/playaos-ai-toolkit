# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`@playaos/cli` — a zero-runtime-dependency TypeScript CLI (`playaos`) for operating a
Burning Man camp via the PlayaOS REST API, plus an AI-agent **skill pack** generated from
the same source. M0 ships read-only commands; write actions (gated behind
`PLAYAOS_ALLOW_WRITES`) are planned for M1.

The CLI is designed to be driven by an AI agent: every data command emits a single line of
JSON and signals outcome via exit code. There is no interactive output. The one non-JSON
path is `help` / `--help` / `-h`, which prints the plain-text USAGE string to stdout.

## Commands

Uses **pnpm** (lockfile committed; CI runs `--frozen-lockfile`). Node >= 20.

```sh
pnpm build            # bundle src/index.ts → dist/index.js via tsup (ESM, node20, adds shebang)
pnpm dev              # tsup --watch
pnpm typecheck        # tsc --noEmit
pnpm test             # vitest run (whole suite)
pnpm test:watch       # vitest

# run a single test file or test
pnpm vitest run src/commands/dues.test.ts
pnpm vitest run -t "filters by status"

# skill pack export (writes dist/hermes/... and dist/openclaw/...)
pnpm export           # both harnesses
pnpm export:hermes
pnpm export:openclaw
```

CI (`.github/workflows/ci.yml`, self-hosted) runs the gate in order: typecheck → test →
build → export. Reproduce locally by running those four. Tests set `VITEST=1`, which the
entrypoint in `src/index.ts` checks to avoid firing the CLI against the test runner's argv.

## Architecture

Two products from one source tree:

### 1. The CLI (`src/`)

Flow per invocation: `src/index.ts route()` dispatches on `argv[2]` to a command in
`src/commands/`. Each command is thin and follows the same shape:

1. validate the subcommand, then `parseFlags`/`parseStrict` (`src/lib/args.ts`)
2. `resolveAuth()` (`src/lib/auth.ts`)
3. `apiFetch()` (`src/lib/http.ts`)
4. optional **client-side** filter
5. `printOk(data)` on success; `die(err)` in the catch

The three `lib/` helpers are the single choke-points — keep concern ownership there, not
in commands:

- **`lib/auth.ts`** — reads `PLAYAOS_API_KEY` (required, `pk_live_*`/`pk_test_*`) and
  `PLAYAOS_API_URL` (default `https://api.playaos.app`, trailing slashes trimmed).
  `Auth.toJSON()` redacts the key so it can never leak into error output.
- **`lib/http.ts`** — the only place that knows the wire format: `/api/v1` prefix, Bearer
  auth, `{ error, code }` error bodies, `Retry-After` parsing. Throws `ApiError`. Skips
  `undefined`/`false`/`NaN` params (the server treats any present value as truthy).
- **`lib/output.ts`** — the JSON envelope and the **exit-code contract**. `mapError` turns a
  thrown value into `{ exitCode, body }`; `printOk`/`printError`/`die`/`usageError` are the
  only writers to stdout/stderr.

This repo deliberately does **not** depend on `@playaos/api-client` (tracked as PLA-775);
`http.ts`/`auth.ts` re-implement just the slices it needs and note where they mirror it.

### Output & exit-code contract (stable; agents depend on it)

```json
// stdout, exit 0
{ "ok": true, "data": <array|object> }
// stderr, non-zero exit  (status and retryAfter are optional)
{ "ok": false, "error": { "code": "<string>", "message": "<string>", "status"?: <number>, "retryAfter"?: <number> } }
```

`error.status` is omitted for `usage` and `network` errors (no HTTP response); `error.retryAfter`
(seconds) is set only on `rate_limit` (429). See `OkBody`/`ErrorBody` in `src/lib/output.ts`.

| Exit | Meaning | `code` |
|------|---------|--------|
| 0 | success | — |
| 1 | network / generic API error | `network` / `api_error` |
| 2 | usage (bad flags, missing API key) | `usage` |
| 3 | auth 401/403 | `auth` |
| 4 | not found 404 | `not_found` |
| 5 | rate limit 429 (`error.retryAfter` seconds) | `rate_limit` |

Changing these codes/shapes is a breaking change for the skill and any agent — update
`SKILL.md`, `src/index.ts` USAGE, and tests together.

### 2. The skill pack (`skills/` + `build/`)

`skills/playaos/SKILL.md` is the **canonical, hand-edited** source (YAML frontmatter +
markdown body + `references/`). `build/skill.ts` parses its frontmatter (`parseFrontmatter`
is pure and unit-tested); `build/export-hermes.ts` and `build/export-openclaw.ts` re-emit
per-harness frontmatter into `dist/hermes/...` and `dist/openclaw/...`. The two harnesses
differ only in frontmatter (Hermes keeps `category`; OpenClaw drops it). **Never edit the
`dist/` copies** — they are regenerated on every `pnpm export`.

## Conventions

- **ESM with `.js` import specifiers** in TypeScript source (e.g. `from "./lib/auth.js"`) —
  required, do not drop the extension.
- **No `console.log`** — all output goes through `lib/output.ts`.
- Strict flag parsing: a valueless/unknown flag or stray positional is a usage error
  (exit 2), never silently coerced.
- Tests are co-located (`*.test.ts`) and mock `fetch`; assert on the JSON body and exit code.
- Known M0 stopgaps carry Linear ticket refs in comments — `dues --status` & `shifts --open`
  filter client-side (PLA-777/778); no pagination yet (PLA-779). Keep these notes in sync
  across code, USAGE, and SKILL.md.

## Adding a command

Create `src/commands/<name>.ts` following the 5-step shape above, register it in the
`route()` switch and the `USAGE` string in `src/index.ts`, add `src/commands/<name>.test.ts`,
and document it in `skills/playaos/SKILL.md` + `references/commands.md`.
