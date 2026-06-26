# AGENTS.md

Agent-focused working notes for `@playaos/cli`. For the human-facing overview see
[`README.md`](./README.md); for deeper architecture/conventions see [`CLAUDE.md`](./CLAUDE.md).

## Project Overview

`@playaos/cli` is a zero-runtime-dependency TypeScript CLI (`playaos`) that queries a Burning
Man camp through the PlayaOS REST API (`/api/v1`), plus an AI-agent **skill pack** generated
from the same source. The CLI is built to be driven programmatically: every data command
prints one line of JSON and signals outcome via exit code (the `help`/`--help`/`-h` path is
the exception — it prints the plain-text USAGE string to stdout). Milestone M0 is read-only;
write actions arrive in M1 behind a `PLAYAOS_ALLOW_WRITES` gate.

- Language/runtime: TypeScript (ESM, `node20` target), Node.js >= 20
- Package manager: pnpm (frozen lockfile in CI)
- Bundler: tsup. Tests: Vitest. Runtime deps: none (Node built-ins only).

## Setup Commands

```sh
pnpm install            # install devDeps (must succeed before any check)
pnpm build              # bundle src/index.ts → dist/index.js (adds shebang)
```

> **First-install gotcha (required):** this pnpm build refuses to install until esbuild's
> postinstall script is approved, failing with `ERR_PNPM_IGNORED_BUILDS`. Approval lives in
> [`pnpm-workspace.yaml`](./pnpm-workspace.yaml) (`allowBuilds: { esbuild: true }` +
> `onlyBuiltDependencies: [esbuild]`). If you see that error, do **not** bypass it — confirm
> that file is intact. The legacy `pnpm.onlyBuiltDependencies` package.json field is ignored
> by pnpm 11.

### Runtime configuration (only needed to actually hit the API)

```sh
export PLAYAOS_API_KEY=pk_live_your_key_here       # required; pk_live_*/pk_test_*
export PLAYAOS_API_URL=https://api.playaos.app     # optional; this is the default
```

## Development Workflow

```sh
pnpm dev                # tsup --watch
pnpm typecheck          # tsc --noEmit
pnpm build              # production bundle → dist/
pnpm export             # regenerate skill pack (hermes + openclaw)
```

Run the CLI from source without building:

```sh
pnpm tsx src/index.ts members list --status active
```

## Testing Instructions

```sh
pnpm test                                   # vitest run — whole suite
pnpm test:watch                             # watch mode
pnpm vitest run src/commands/dues.test.ts   # one file
pnpm vitest run -t "filters by status"      # one test by name
```

- Tests are **co-located** next to source as `*.test.ts`.
- They mock `fetch`; assert on **both** the JSON body and the **exit code**.
- The entrypoint checks `VITEST=1` so importing `route` in a test never fires the CLI against
  the runner's argv — keep that guard intact.
- Add or update tests for any code you change. Fix all type and test errors until green.

## Code Style

- **ESM with `.js` import specifiers in TypeScript source** (e.g. `from "./lib/auth.js"`) —
  required; do not drop the extension.
- **No `console.log`.** All output flows through `src/lib/output.ts`.
- Keep commands thin. Concern ownership lives in three `lib/` choke-points — put logic there,
  not in commands:
  - `lib/auth.ts` — resolve/redact API key + base URL.
  - `lib/http.ts` — the only code that knows the wire format (`/api/v1`, Bearer,
    `{ error, code }` bodies, `Retry-After`). Throws `ApiError`.
  - `lib/output.ts` — JSON envelope + exit-code mapping (`printOk`/`die`/`usageError`).
- Strict flag parsing (`lib/args.ts`): an unknown/valueless flag or stray positional is a
  usage error (exit 2), never silently coerced.
- M0 stopgaps carry Linear ticket refs in comments — keep them in sync across code, the
  `USAGE` string in `src/index.ts`, and `skills/playaos/SKILL.md`:
  client-side `dues --status` & `shifts --open` (PLA-777/778); no pagination (PLA-779);
  no `@playaos/api-client` dep (PLA-775).

### Output & exit-code contract (stable — agents depend on it)

```json
{ "ok": true,  "data": <array|object> }                                                       // stdout, exit 0
{ "ok": false, "error": { "code": "...", "message": "...", "status"?: 0, "retryAfter"?: 0 } } // stderr, non-zero
```

`error.status` and `error.retryAfter` are optional: `status` is omitted for `usage`/`network`
errors; `retryAfter` (seconds) is set only on `rate_limit` (429).

Exit codes: `0` ok · `1` network/api_error · `2` usage · `3` auth (401/403) ·
`4` not_found (404) · `5` rate_limit (429, honor `error.retryAfter`). Changing any of these is
a breaking change — update `SKILL.md`, the `index.ts` USAGE string, and tests together.

## Adding a Command

1. Create `src/commands/<name>.ts` following the existing 5-step shape (validate subcommand →
   `parseFlags`/`parseStrict` → `resolveAuth` → `apiFetch` → optional client-side filter →
   `printOk`/`die`). Mirror `src/commands/dues.ts` or `shifts.ts`.
2. Register it in the `route()` switch **and** the `USAGE` string in `src/index.ts`.
3. Add `src/commands/<name>.test.ts`.
4. Document it in `skills/playaos/SKILL.md` and `skills/playaos/references/commands.md`.

## Skill Pack (generated — do not hand-edit dist)

`skills/playaos/SKILL.md` is the canonical, hand-edited source. `build/skill.ts` parses its
frontmatter (`parseFrontmatter` is pure + unit-tested); `build/export-hermes.ts` and
`build/export-openclaw.ts` re-emit per-harness frontmatter into `dist/hermes/...` and
`dist/openclaw/...`. The two harnesses differ only in frontmatter (Hermes keeps `category`;
OpenClaw drops it). Never edit the `dist/` copies — `pnpm export` regenerates them.

## Build and Deployment

- `pnpm build` → `dist/index.js` (ESM, shebang, `bin: playaos`). `files` ships `dist` only.
- `pnpm export` → `dist/hermes/...` + `dist/openclaw/...` skill packs.

## CI / Pull Request Guidelines

- CI (`.github/workflows/ci.yml`, self-hosted) gate, in order:
  **typecheck → test → build → export**. Reproduce locally:

  ```sh
  pnpm typecheck && pnpm test && pnpm build && pnpm export
  ```

- A local **ECC pre-push hook** runs typecheck + build; it must pass to push. Do **not**
  bypass git hooks (`--no-verify` is blocked) — fix the underlying failure.
- Conventional commit messages (`docs:`, `feat:`, `fix:`, `chore:`, …).
- Branch off `main` for changes (the default branch is protected by workflow convention).
- Graphite-style stacks: CI cancels superseded runs on the same ref and skips runs already
  covered by a parent PR.

## Security Notes

- Never hardcode the API key. It comes from `PLAYAOS_API_KEY`; `Auth.toJSON()` redacts it so
  it can't leak into error output — preserve that redaction when touching `lib/auth.ts`.
- Don't log request URLs with the bearer token attached.
