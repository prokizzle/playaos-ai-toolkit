# PlayaOS CLI

> Operate your Burning Man camp from the terminal — or from an AI agent.

[![CI](https://github.com/playaos/ai-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/playaos/ai-toolkit/actions/workflows/ci.yml)
![npm](https://img.shields.io/badge/npm-%40playaos%2Fcli-cb3837)
![version](https://img.shields.io/badge/version-0.1.0-blue)
![node](https://img.shields.io/badge/node-%3E%3D20-339933)
![license](https://img.shields.io/badge/license-MIT-green)

`@playaos/cli` is a zero-runtime-dependency TypeScript CLI (`playaos`) for querying a
Burning Man camp through the [PlayaOS](https://playaos.app) API — members, applications,
dues, shifts, commitments, waivers, payments, org config, plus a reports rollup, and the
public gift layer (events, art, packing list, camp directory, marketplace). It ships
alongside an **AI-agent skill pack** generated from the same source, so the same
capabilities are available to humans at a terminal and to LLM agents.

Every data command emits a single line of JSON and signals its outcome via exit code — built
to be driven programmatically. (The exception is `playaos help` / `--help` / `-h`, which
prints the plain-text usage string to stdout.)

> **Status: read-only by design (ADR 072).** The MCP server (`@playaos/mcp`, in the
> `playa-os` repo) is the primary agent surface and owns writes; this CLI is a thin,
> read-only ops wrapper over `@playaos/api-client` — see
> [Project Architecture](#project-architecture).

---

## Technology Stack

| Concern | Choice |
|---------|--------|
| Language | TypeScript (ESM, `node20` target) |
| Runtime | Node.js >= 20 |
| Package manager | pnpm (frozen lockfile in CI) |
| Bundler | [tsup](https://tsup.egoist.dev/) — single `dist/index.js` with shebang |
| Tests | [Vitest](https://vitest.dev/) |
| Runtime dependencies | **none** — `@playaos/api-client` is a devDependency, bundled at build time (Node built-ins + `fetch` at runtime) |
| CI | GitHub Actions (self-hosted), Graphite CI optimizer |

---

## Project Architecture

Two products are built from one source tree:

```
                 ┌─────────────────────────┐
   argv ───────► │  src/index.ts  route()  │  dispatch on argv[2]
                 └────────────┬────────────┘
                              ▼
                 ┌─────────────────────────┐
                 │  src/commands/<name>.ts  │  thin: validate → fetch → print
                 └──┬─────────────┬─────────┘
                    ▼             ▼
         lib/client.ts       lib/http.ts        (camp / public split, see below)
                    │             │
                    └──────┬──────┘
                           ▼
                     lib/output.ts  ──► JSON envelope + exit code
```

**Per-invocation flow** in each command:

1. Validate subcommand, then `parseFlags` / `parseStrict` (`src/lib/args.ts`, strict)
2. Resolve auth and fetch — see the camp/public split below
3. `printOk(data)` on success; `die(err)` in the catch

Commands split into two families depending on which surface they talk to:

- **Camp commands** (`org`, `members`, `applications`, `dues`, `shifts`, `reports`,
  `commitments`, `waivers`, `payments`) go through `lib/client.ts`'s `resolveClient()`,
  which hands `PLAYAOS_API_KEY` to `@playaos/api-client` — **the only package that knows
  the camp wire format**. Most of these hit `/api/v1/*` with `Authorization: Bearer`;
  `commitments`/`waivers` hit the client's embed surface (`/api/embed/v1/*` with an
  `X-Camp-Key` header + `camp_key` query param) instead — same camp key, different wire
  shape, invisible from this CLI's output contract either way.
- **Public gift-layer commands** (`events`, `art`, `packing`, `directory`, `marketplace`)
  go through `lib/http.ts`'s `publicFetch`/`publicPost`, hitting `/api/public/*` directly
  — anonymous for reads, `Authorization: Bearer $PLAYAOS_USER_KEY` for the writes
  (`marketplace post`, `packing vote`/`add`). `@playaos/api-client` doesn't expose this
  gift-layer surface, so the CLI keeps its own thin helper for it.

The other `lib/` files are the remaining choke-points:

- **`lib/auth.ts`** — resolves `PLAYAOS_API_KEY` / `PLAYAOS_USER_KEY` + `PLAYAOS_API_URL`;
  rejects a key in the wrong tier's slot client-side (before any request); redacts the
  key from any serialized output.
- **`lib/output.ts`** — owns the JSON envelope and the exit-code contract.

**Camp commands are read-only in this CLI, by design, not as a temporary gap.** ADR 072
(in the `playa-os` repo) makes the MCP server the primary, canonical agent surface, and
this CLI a thin wrapper that only ever adds commands over what `@playaos/api-client`
already exposes — camp writes (approve applicant, shift signup, collect dues, send
email, update a member) live in the MCP server, not here. Public gift-layer writes
(`marketplace post`, `packing vote`/`add`) are a separate exception, already shipped,
scoped to a personal `pk_user_*` key rather than the camp key.

### Skill pack

Two hand-edited skills live under `skills/`:

- **`playaos`** — the full camp skill: MCP tools as the primary path (see `SKILL.md`),
  this CLI as the terminal/cron/non-MCP fallback. Needs a camp key (`PLAYAOS_API_KEY`)
  for camp data, and/or a personal key (`PLAYAOS_USER_KEY`) for gift-layer writes.
- **`playaos-public`** — the no-key public gift-layer skill (`requires_env: []`): events,
  art, packing list + catalog, directory, marketplace search, plus the optional
  `PLAYAOS_USER_KEY` writes. Built for zero-setup distribution.

`build/skill.ts` parses their frontmatter, and `build/export-hermes.ts` /
`build/export-openclaw.ts` re-emit per-harness variants of **both** into `dist/hermes/...`
and `dist/openclaw/...`. The `dist/` copies are generated — never edit them by hand.

---

## Getting Started

### Prerequisites

- Node.js >= 20
- pnpm
- A PlayaOS API key (`pk_live_*` / `pk_test_*`) from `https://app.playaos.app/orgs/<orgId>/developer`
  (run `playaos setup` after install to print the correct URL for your context)

### Install (as a tool)

```sh
npm install -g @playaos/cli
```

### Configure

```sh
export PLAYAOS_API_KEY=pk_live_your_key_here
# optional — defaults to https://api.playaos.app
export PLAYAOS_API_URL=https://your-camp.api.playaos.app
```

### Use

```sh
playaos setup                              # print key-creation URLs + tier table (no key needed)
playaos auth test                          # validate configured key(s), report tier + scope
playaos org get                            # camp config
playaos members list --status active       # members by status / role
playaos members get <id>                   # one member
playaos applications list --status pending  # applications by status / year
playaos dues list --status unpaid          # dues rows
playaos shifts list --open                 # shifts with open slots
playaos reports summary                    # dues/shifts/applications rollup
playaos commitments list                   # commitment definitions
playaos waivers active                     # this year's active waiver
playaos payments page <memberId>           # a member's payment page/link
playaos help                               # full usage
```

### Build from source

```sh
git clone https://github.com/playaos/ai-toolkit.git
cd ai-toolkit
pnpm install
pnpm build        # → dist/index.js
pnpm test
```

---

## Distribution

### Install a skill into an AI agent

Generate the per-harness bundles, then hand a skill folder to your agent:

```sh
pnpm export        # → dist/hermes/... and dist/openclaw/...
pnpm pack:skills   # → dist/bundles/<harness>-<skill>.tar.gz
```

Each bundle is a self-contained `SKILL.md` + `references/`. Drop the folder into your
agent's skills directory:

| Agent | Skill | Bundle |
|-------|-------|--------|
| Hermes | camp (needs `PLAYAOS_API_KEY`) | `dist/hermes/productivity/playaos` |
| Hermes | public (no key) | `dist/hermes/productivity/playaos-public` |
| OpenClaw / ClawHub | camp | `dist/openclaw/playaos` |
| OpenClaw / ClawHub | public | `dist/openclaw/playaos-public` |

The `-public` bundle needs no API key — it works the moment the `playaos` CLI is
installed. At launch, the same bundles are attached to each GitHub release (below) so
users can install without cloning.

### Publishing (maintainers)

Releases are cut by pushing a version tag; `.github/workflows/release.yml` does the rest:

```sh
git tag v0.1.0
git push origin v0.1.0
```

The workflow re-runs typecheck/test/build/export, publishes `@playaos/cli` to npm
(`--access public --provenance`), and creates a GitHub release with the skill bundles
attached. It is **dormant until a tag is pushed** and requires one repo secret:

- `NPM_TOKEN` — an npm automation token with publish rights to the `@playaos` scope.

---

## Output Contract

Stable — agents depend on it. Success goes to **stdout**, failure to **stderr**:

```json
{ "ok": true,  "data": <array|object> }
{ "ok": false, "error": { "code": "<string>", "message": "<string>", "status"?: <number>, "retryAfter"?: <number> } }
```

`error.status` and `error.retryAfter` are **optional**: `status` is omitted for `usage` and
`network` errors (no HTTP response), and `retryAfter` (seconds) is only set on `rate_limit`
(429) responses.

| Exit | Meaning | `code` | Action |
|------|---------|--------|--------|
| 0 | success | — | parse stdout JSON |
| 1 | network / generic API error | `network` / `api_error` | surface to user |
| 2 | usage (bad flags, missing key) | `usage` | fix command / set `PLAYAOS_API_KEY` |
| 3 | auth 401/403 | `auth` | check `PLAYAOS_API_KEY` |
| 4 | not found 404 | `not_found` | verify the ID |
| 5 | rate limit 429 | `rate_limit` | wait `error.retryAfter` s, retry once |

---

## Project Structure

```
.
├── src/
│   ├── index.ts             # entrypoint + route() + USAGE
│   ├── commands/             # org, members, applications, dues, shifts, reports,
│   │                          # commitments, waivers, payments, setup, auth,
│   │                          # events, art, packing, directory, marketplace (+ *.test.ts)
│   └── lib/                  # client, auth, http, args, output, errors (+ *.test.ts)
├── skills/
│   ├── playaos/               # full camp skill (SKILL.md + references/)
│   └── playaos-public/        # no-key public gift-layer skill
├── build/                    # skill.ts + export-hermes.ts + export-openclaw.ts
├── docs/plans/                # design + milestone implementation notes
├── install/                  # hermes.sh, openclaw.sh installers
├── .github/workflows/ci.yml
├── CLAUDE.md                 # guidance for AI coding agents
└── package.json
```

---

## Key Features

- **Camp reads + a rollup report** — members, applications, dues, shifts, org config,
  commitments, waivers, member payment pages, plus `reports summary` (a dues/shifts/
  applications rollup built entirely on existing reads).
- **Public gift-layer access** — events, art, packing list/catalog, camp directory,
  marketplace search with no key; marketplace post + packing vote/add with a personal
  `PLAYAOS_USER_KEY`.
- **JSON-only, exit-code-driven** output — first-class for scripting and AI agents.
- **Strict flag parsing** — an unknown/valueless flag or stray positional is a usage error,
  never silently coerced.
- **Client-side tier-mismatch detection** — a `pk_user_*` key in `PLAYAOS_API_KEY` (or vice
  versa) fails fast with a message naming the mismatch, before any request goes out.
- **Secret-safe** — the API key is redacted from all serialized output.
- **Zero runtime dependencies** — small, auditable, fast to install.
- **Dual-harness skill pack** — one canonical skill exported for Hermes and OpenClaw.

---

## Development Workflow

```sh
pnpm dev              # tsup --watch
pnpm typecheck        # tsc --noEmit
pnpm test             # vitest run
pnpm test:watch
pnpm build            # bundle to dist/
pnpm export           # regenerate skill pack (hermes + openclaw)
```

Run a single test:

```sh
pnpm vitest run src/commands/dues.test.ts
pnpm vitest run -t "filters by status"
```

CI gate (self-hosted, in order): **typecheck → test → build → export**. Reproduce locally by
running those four. Branching uses Graphite-style stacks; the CI optimizer skips runs already
covered by a parent PR.

---

## Coding Standards

- **ESM with `.js` import specifiers** in TypeScript source (`from "./lib/auth.js"`) —
  required.
- **No `console.log`** — all output flows through `lib/output.ts`.
- Keep commands thin; camp commands go through `lib/client.ts` (`@playaos/api-client`),
  public gift-layer commands through `lib/http.ts` — don't cross the two.
- New commands only wrap what `@playaos/api-client` (or the public gift-layer API)
  already exposes — adding a genuinely new capability starts upstream, in the
  `playa-os` repo (API route → MCP tool → optional CLI wrapper here), per ADR 072.
- `shifts list --open` filters **client-side** — not a stopgap, a workaround for a live
  API bug (PLAYAAI-1: the server 500s on the `openOnly` param).

See [`CLAUDE.md`](./CLAUDE.md) for the full architecture and conventions reference.

---

## Testing

[Vitest](https://vitest.dev/), with tests co-located next to source (`*.test.ts`). Tests mock
`fetch` and assert on both the JSON body and the exit code. The entrypoint checks `VITEST=1`
so importing `route` in a test never fires the CLI against the runner's argv.

```sh
pnpm test
```

---

## Known Limitations

- **Camp writes aren't in this CLI.** By design (ADR 072), not a temporary gap — they
  live in the MCP server. See [Project Architecture](#project-architecture).
- `shifts list --open` filters **client-side**: the live API 500s on the server-side
  `openOnly` param (PLAYAAI-1), so a page can return fewer rows than `--limit` requested
  when `--open` narrows it.
- Several parity-epic tickets (PLAYAAI-2/3/4/5/7/8/9/10 and others) are blocked on
  upstream work in the `playa-os` repo — a missing REST route, a missing
  `@playaos/api-client` method, or a missing MCP tool. Each has a linked backend-gap
  issue in Linear's `PLA` team.

---

## Contributing

1. Follow the **command shape** above and the [Coding Standards](#coding-standards).
2. Adding a command: create `src/commands/<name>.ts`, register it in `route()` and the
   `USAGE` string in `src/index.ts`, add `src/commands/<name>.test.ts`, and document it in
   `skills/playaos/SKILL.md` + `references/commands.md`.
3. Ensure the CI gate passes locally: `pnpm typecheck && pnpm test && pnpm build && pnpm export`.
4. Use existing commands (e.g. `src/commands/dues.ts`, `src/commands/reports.ts`) as
   exemplars for structure and error handling.

---

## License

MIT
