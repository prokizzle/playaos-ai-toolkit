# PlayaOS CLI + Skill Pack — M0 Implementation Plan (REVISED)

> Supersedes `2026-06-17-m0-implementation.md`. The original was written against an
> assumed `@playaos/api-client` shape that does not match the published `0.11.0`.
> This revision is grounded in the real API contract (`../playa-os/apps/docs/openapi.json`)
> and the real client source (`../playa-os/packages/api-client/src/`).

**Goal:** Build the `playaos` CLI (read commands, manual `PLAYAOS_API_KEY` auth) and export a
canonical SKILL.md to both OpenClaw and Hermes harnesses — the fully unblocked M0 milestone.

## Why this differs from the original plan

The original plan called `@playaos/api-client` as callable methods (`client.org()`,
`client.members()`, `client.dues()`) and assumed `/applications` + `/shifts` were not on the
client. Verified ground truth:

- The real client exposes **namespaced objects**: `client.org.get()`, `client.members.list()`,
  `client.members.get(id)`, `client.applications.list()`, `client.dues.list()`,
  `client.shifts.list()`. Calling them as functions does not typecheck and crashes at runtime.
- Those client methods **already match the OpenAPI exactly** (same endpoints, same params,
  `Authorization: Bearer`). So the client is not actually missing endpoints.
- The design-doc CLI surface (`dues --status`, `shifts --open/--role`, `--limit/--cursor`,
  `nextCursor`) is **not supported by the API or the client** — every list returns a plain,
  unpaginated array.
- `@playaos/api-client` public-registry availability is uncertain (earlier 404 unauthenticated).

**Decision (per user):** implement directly against the REST API with a thin raw-`fetch`
layer, **no runtime dependency on `@playaos/api-client`**. This makes `@playaos/cli`
self-contained and publishable, and is the literal reading of "implement the API directly."
Gaps are tracked in Linear:

- **PLA-775** umbrella — migrate CLI from raw fetch to `@playaos/api-client` once gaps close
- **PLA-776** — publish `@playaos/api-client` to public npm
- **PLA-777** — add payment-status filter to `GET /dues` (`dues list --status`)
- **PLA-778** — add open-slots filter to `GET /shifts` (`shifts list --open`)
- **PLA-779** — add cursor pagination to list endpoints (`--limit/--cursor`, `nextCursor`)

## Verified API contract (ground truth)

Base: `https://api.playaos.app`, routes under `/api/v1`. Auth: `Authorization: Bearer pk_live_*`.
Error body: `{ "error": string, "code": string }`. No endpoint supports pagination.

| Command | HTTP | Real query params | Returns |
|---|---|---|---|
| `org get` | `GET /org` | — | `Org` object |
| `members list` | `GET /members` | `role` (member\|admin\|applicant\|super_admin), `status` | `Member[]` |
| `members get <id>` | `GET /members/{id}` | — | `Member` (404 possible) |
| `applications list` | `GET /applications` | `status` (draft\|pending\|invite_sent\|interview_scheduled\|interviewed\|approved\|waitlisted\|rejected), `year` | `Application[]` |
| `dues list` | `GET /dues` | `userId` (uuid), `year` | `DuesStatus[]` (userId, year, paymentStatus, amountOwed, amountPaid, balance) |
| `shifts list` | `GET /shifts` | `year`, `fromDate` (YYYY-MM-DD), `toDate`, `publishedOnly` (bool) | `Shift[]` (maxSlots, shiftSignups[], shiftType) |

**Client-side filters (stopgaps, documented in SKILL, tracked PLA-777/778):**
- `dues list --status <paymentStatus>` → fetch all, filter rows by `paymentStatus` (case-insensitive).
- `shifts list --open` → fetch all, keep shifts where `(maxSlots ?? Infinity) > shiftSignups.length`.

**Output contract:** success `{ "ok": true, "data": <any> }` to stdout; error
`{ "ok": false, "error": { "code", "message", "status?", "retryAfter?" } }` to stderr.
`nextCursor` is reserved in the envelope type but unset until PLA-779.

Exit codes: 0=ok, 1=generic/network, 2=usage, 3=auth(401/403), 4=not-found(404), 5=rate-limit(429).

## Architecture

Flat TS package (`src/`), tsup → single ESM binary `dist/index.js`. **No runtime deps.**
- `src/lib/errors.ts` — `ApiError(status, code, message)`, `UsageError(message)`
- `src/lib/output.ts` — `mapError`, `printOk`, `printError`, `die`, `usageError`
- `src/lib/http.ts` — `apiFetch<T>({baseUrl, apiKey, path, params})`
- `src/lib/auth.ts` — `resolveAuth()` → `{apiKey, baseUrl, toJSON()}` (redacts key; trims baseUrl)
- `src/commands/{org,members,applications,dues,shifts}.ts`
- `src/index.ts` — router + usage
- `skills/playaos/SKILL.md` + `references/commands.md`
- `build/export-{hermes,openclaw}.ts`, `install/{hermes,openclaw}.sh`, `.github/workflows/ci.yml`

---

## Task 1: Scaffold

Create `package.json` (name `@playaos/cli`, type module, bin `playaos`→`./dist/index.js`,
scripts dev/build/typecheck/test/test:watch/export:hermes/export:openclaw/export, **NO
dependencies**, devDependencies `@types/node ^22`, `tsup ^8.5.1`, `tsx ^4.19.4`,
`typescript ^6 || ^5.6`, `vitest ^4`, engines node>=20, license MIT), `tsconfig.json`
(ES2022/NodeNext/strict, rootDir src, outDir dist), `tsup.config.ts` (entry src/index.ts,
esm, node20, clean, banner `#!/usr/bin/env node`), `vitest.config.ts` (node env),
`.gitignore` (node_modules, dist, *.js.map, .env*), `.npmrc`.
Then `pnpm install`; `git init`; commit.

## Task 2: errors.ts (+test) — TDD

`ApiError extends Error` (readonly status, code; name "ApiError"). `UsageError extends Error`.
Test: instances carry status/code/message and pass `instanceof`.

## Task 3: output.ts (+test) — TDD

`mapError(err)`: `err instanceof ApiError` → 401/403 auth/3, 404 not_found/4, 429 rate_limit/5
(parse `retry-after:\s*(\d+)` from message → retryAfter), other api_error/1; `TypeError`
containing "fetch" → network/1; else api_error/1. `printOk(data, {nextCursor?})`, `printError`
(→exit code), `die` (process.exit), `usageError` (exit 2). Tests mirror original Task 2 tests
but import `ApiError` from `./errors.js`.

## Task 4: http.ts (+test) — TDD

`apiFetch<T>({baseUrl, apiKey, path, params})`: build `${baseUrl}/api/v1${path}`, set query
params skipping `undefined` and `false`, `GET` with Bearer header, throw `ApiError` on non-ok
(parse `{error,code}`), else `res.json()`. Tests mock global `fetch`: 200 returns JSON + asserts
URL/header; params appended; non-ok throws `ApiError`.

## Task 5: auth.ts (+test) — TDD

`resolveAuth()`: read `PLAYAOS_API_KEY` (throw `UsageError` if missing), `PLAYAOS_API_URL`
default `https://api.playaos.app`, trim trailing slashes from baseUrl, `toJSON()` returns
`{apiKey:"pk_live_[redacted]", baseUrl}`. Tests: returns key/url; default url; throws on missing;
redacts in JSON.stringify.

## Task 6: org command (+test) — TDD

`orgCommand(args)`: require sub `get` (else usageError 2); `apiFetch({...auth, path:"/org"})`;
printOk; catch→die. Tests mock fetch + stub process: prints data; 401→exit 3 auth; unknown sub→exit 2.

## Task 7: members command (+test) — TDD

`membersCommand(args)`: `list` → parseArgs `{role,status}` → `apiFetch({path:"/members", params})`;
`get <id>` (usageError if no id) → `apiFetch({path:"/members/"+encodeURIComponent(id)})`. printOk/die.
Tests: list returns array; passes role/status params (assert URL); get returns member; get without id→exit 2.

## Task 8: applications command (+test) — TDD

`applicationsCommand(args)`: `list` → parseArgs `{status, year}` → params `{status, year:parseInt}`
→ `apiFetch({path:"/applications"})`. Tests: lists; `--status approved`→`status=approved` in URL;
`--year 2025`→`year=2025`.

## Task 9: dues command (+test) — TDD

`duesCommand(args)`: `list` → parseArgs `{user, year, status}` → `apiFetch<DuesRow[]>({path:"/dues",
params:{userId:user, year}})`; if `--status`, filter `rows.filter(r => (r.paymentStatus ?? "").toLowerCase()
=== status.toLowerCase())` (CLIENT-SIDE, comment refs PLA-777). printOk. `interface DuesRow {
paymentStatus?: string | null }`. Tests: lists; `--user`/`--year` → query params; `--status unpaid`
filters rows client-side (mock returns mixed paymentStatus, assert only matching returned).

## Task 10: shifts command (+test) — TDD

`shiftsCommand(args)`: `list` → parseArgs `{year, from, to, published(bool), open(bool)}` →
`apiFetch<ShiftRow[]>({path:"/shifts", params:{year, fromDate:from, toDate:to, publishedOnly:published||undefined}})`;
if `--open`, filter `rows.filter(s => (s.maxSlots ?? Infinity) > (s.shiftSignups?.length ?? 0))`
(CLIENT-SIDE, comment refs PLA-778). `interface ShiftRow { maxSlots?: number|null; shiftSignups?: unknown[] }`.
Tests: lists; `--published`→`publishedOnly=true`; `--open` filters full shifts out (mock maxSlots vs signups).

## Task 11: index router (+test) + build smoke — TDD

`route(args)`: switch org/members/applications/dues/shifts; help/-h/--help prints USAGE;
default→usageError. Top-level `route(process.argv.slice(2)).catch(()=>{})`. USAGE lists real
flags only. Tests: routes each command with rest args; unknown→exit 2; empty→exit 2.
Then `pnpm build` && `node dist/index.js help`.

## Task 12: SKILL.md + references/commands.md

Canonical `skills/playaos/SKILL.md` (frontmatter name/description/license/version/metadata.category/
requires_env). Document real flags, output contract, **Known limitations (M0)**: `dues --status`
and `shifts --open` are client-side filters (PLA-777/778); no pagination yet (PLA-779); writes are
M1. Error/exit-code table. `references/commands.md` full reference with real params.

## Task 13: export-hermes.ts + run

Rewrite frontmatter to Hermes subset (flat `category`, `requires_env`), write
`dist/hermes/productivity/playaos/SKILL.md`. Run + verify.

## Task 14: export-openclaw.ts + run

Rewrite frontmatter to OpenClaw subset, write `dist/openclaw/playaos/SKILL.md`. Run + verify.

## Task 15: install scripts

`install/hermes.sh` (copy dist→`~/.hermes/skills/productivity/playaos`), `install/openclaw.sh`
(print path / `openclaw skills install`). chmod +x.

## Task 16: CI workflow

`.github/workflows/ci.yml`: checkout, pnpm setup, node 20, `pnpm install --frozen-lockfile`,
typecheck, test, build, export.

## Task 17: Final smoke

`pnpm typecheck && pnpm test && pnpm build && pnpm export`; `node dist/index.js help`;
`node dist/index.js members list` with no key → auth/exit-related error JSON;
`PLAYAOS_API_KEY=pk_live_fake node dist/index.js members list` → `{ok:false}` JSON. Final commit.

---

## M0 complete (revised)

- `playaos` binary: `org get`, `members list/get`, `applications list`, `dues list`, `shifts list`
- Standalone (no runtime deps); raw fetch against verified `/api/v1` contract
- Manual `PLAYAOS_API_KEY` auth + redaction; typed exit codes; `{ok,data}` / `{ok,error}` JSON
- Client-side stopgap filters: `dues --status`, `shifts --open` (PLA-777/778)
- Canonical SKILL.md + commands.md; Hermes + OpenClaw exporters; install scripts; CI
- Gaps tracked: PLA-775/776/777/778/779

**Next M1:** write commands (`applications update`, `shifts signup`, `dues collect`,
`payments page`, `email send`) + `PLAYAOS_ALLOW_WRITES` gate + recipes; revisit PLA-775 to adopt
`@playaos/api-client` if PLA-776 lands.
