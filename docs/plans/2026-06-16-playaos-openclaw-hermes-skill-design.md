# PlayaOS OpenClaw/Hermes Skill Design

**Date:** 2026-06-16  
**Repo:** `playa-os-ai-toolkit` (sibling of `playa-os`)  
**Status:** Design — ready for M0 implementation

---

## Goal

Produce installable PlayaOS skill packs for OpenClaw and Hermes agent harnesses. Skill packs let an agent query camp data, take admin actions, and run automations against the PlayaOS REST API (`api.playaos.app/api/v1`) using natural language.

---

## Background

- **PlayaOS** (`playa-os`) — Burning Man camp membership/admin portal. Next.js + Supabase + Drizzle. Exposes a REST API (`api.playaos.app/api/v1`, bearer auth `pk_live_*`), an MCP server (`@playaos/mcp`), and a typed client (`@playa-os/api-client`).
- **OpenClaw** — agent harness; extends via `SKILL.md` packs and a typed plugin SDK (ClawHub registry).
- **Hermes** (Nous Research) — self-improving agent harness; extends via `SKILL.md` packs installed under `~/.hermes/skills/<category>/<name>/`. Dominant pattern: wrap a REST API with a small CLI.
- Both harnesses share the same `SKILL.md` instruction-pack format (Anthropic Agent-Skills lineage).
- PlayaOS already has `packages/mcp` (MCP tools + resources) — this toolkit fills the complementary **portable skill** gap.

---

## Architecture

### Approach: CLI + thin SKILL.md packs

One small `playaos` CLI (wraps `@playa-os/api-client`) + one canonical `SKILL.md` exported to both harnesses. Matches the proven Hermes pattern (notion→`ntn`, google→`gws`). Auth, pagination, and error shapes are hidden in the CLI; skills stay short.

Not chosen:
- **Pure curl skills** — too much per-call reasoning, fragile pagination.
- **Wrap existing MCP** — adds a daemon, not really a skill, fights Hermes CLI-first model.

### Repo layout

```
playa-os-ai-toolkit/
  packages/
    cli/                  # playaos binary (deps: @playa-os/api-client)
      src/
        commands/         # members.ts, applications.ts, dues.ts, shifts.ts, org.ts,
        │                 # payments.ts, email.ts, login.ts
        auth/             # keyring.ts, credentials.ts, otp.ts
        index.ts          # CLI entrypoint
      package.json
      tsconfig.json
      tsup.config.ts

  skills/
    playaos/
      SKILL.md            # canonical source (both harnesses)
      references/
        commands.md       # full CLI command reference
        recipes.md        # multi-step automation playbooks
        server-contract.md # OTP + api-key endpoint specs (mock target)

  build/
    export-hermes.ts      # rewrite frontmatter → dist/hermes/playaos/
    export-openclaw.ts    # rewrite frontmatter → dist/openclaw/
    validate-hermes.ts    # run Hermes frontmatter validator
    validate-openclaw.ts  # lint OpenClaw skill

  install/
    hermes.sh             # cp dist/hermes/playaos → ~/.hermes/skills/productivity/playaos/
    openclaw.sh           # install dist/openclaw/ into OpenClaw workspace

  dist/
    hermes/
      playaos/            # generated — gitignored
    openclaw/             # generated — gitignored

  docs/
    plans/
      2026-06-16-playaos-openclaw-hermes-skill-design.md  # this file
```

---

## CLI command surface

### Global

```
PLAYAOS_API_KEY=pk_live_*   # bearer auth
PLAYAOS_API_URL=https://...  # per-camp base (default: https://api.playaos.app)
PLAYAOS_ALLOW_WRITES=1       # opt in to write commands (client-side gate)
```

Output: `--json` (default, agent-parseable), `--table` (human).

### Read commands (GET endpoints)

```sh
playaos members list       [--status <status>] [--role <role>] [--limit n] [--cursor c]
playaos members get        <id>
playaos applications list  [--status draft|pending|approved|waitlisted|rejected|...]
playaos applications get   <id>
playaos dues list          [--status unpaid|paid] [--limit n] [--cursor c]
playaos shifts list        [--role grill_master|batter_maker|...] [--open]
playaos org get
```

### Write commands (gated)

Writes require `--yes` OR `PLAYAOS_ALLOW_WRITES=1`. Without either, print intended call and exit 2 (dry-run).

```sh
playaos applications update <id> --status <approved|waitlisted|rejected|...>
playaos shifts signup       <shiftId> --member <memberId>
playaos dues collect        <memberId> --amount <cents>
playaos payments page       --member <memberId> [--amount <cents>]
playaos email send          --to <memberId> --subject <str> --body <str>
```

### Auth commands

```sh
playaos login [--email <addr>]         # start OTP flow
playaos login --code <6digit>          # verify OTP, mint + store api key
playaos login --allow-writes           # mint key with write scopes
playaos logout                         # revoke stored key
playaos whoami                         # print current org + scopes
```

Manual fallback (always works): set `PLAYAOS_API_KEY` env directly from the developer page.

### Output contract

Success (exit 0):
```json
{ "ok": true, "data": { ... } }
```

List success (exit 0):
```json
{ "ok": true, "data": [...], "nextCursor": "<cursor|null>" }
```

Error (stderr, exit ≠ 0):
```json
{ "ok": false, "error": { "code": "<code>", "message": "<msg>", "status": 401 } }
```

Exit codes:
| Code | Meaning |
|------|---------|
| 0 | Success |
| 1 | Generic/network error |
| 2 | Dry-run / usage error |
| 3 | Auth error (401/403) |
| 4 | Not found (404) |
| 5 | Rate limit (429) — includes `retryAfter` in error body |

---

## SKILL.md authoring

### Canonical source: `skills/playaos/SKILL.md`

Written once; exporters rewrite frontmatter and directory layout per harness.

Frontmatter (superset — exporters strip unknown fields):

```yaml
---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org; approve applications, sign up
  shifts, collect dues, and send email.
license: MIT
version: 0.1.0
metadata:
  category: productivity
  requires_env:
    - PLAYAOS_API_KEY
---
```

Body structure (progressive disclosure):

1. **Setup** — install `playaos` CLI, run `playaos login` (OTP) or set `PLAYAOS_API_KEY` env.
2. **When to use** — questions about members/dues/shifts/applications; admin actions.
3. **Core workflow** — `playaos <cmd> --json`, parse `ok`+`data`+`nextCursor`, paginate, act.
4. **Worked examples** — chase unpaid dues, approve applicant, fill open shifts.
5. **Write safety** — explain `--yes` / `PLAYAOS_ALLOW_WRITES`; agent must confirm before writes.
6. **See also** — `references/commands.md`, `references/recipes.md`.

### Export rules

- `export-hermes.ts` → `dist/hermes/productivity/playaos/SKILL.md` with Hermes-subset frontmatter; runs `hermes skills validate`.
- `export-openclaw.ts` → `dist/openclaw/playaos/SKILL.md` with OpenClaw-subset frontmatter; runs OpenClaw skill lint.
- Skill prose is **never duplicated** — only frontmatter + directory layout differ.

---

## Automations

The CLI is the unit of work; each harness's native scheduler drives it.

**OpenClaw:** native `cron` tool triggers a recipe on schedule.  
**Hermes:** scheduled run loads the skill, executes same recipe.

Recipes (`references/recipes.md`):

| Recipe | Trigger | Steps |
|--------|---------|-------|
| `chase-unpaid-dues` | Nightly | `dues list --status unpaid` → draft reminder via `email send` |
| `fill-open-shifts` | Weekly | `shifts list --open` → assign available members via `shifts signup --yes` |
| `triage-applications` | On demand | `applications list --status pending` → review each → `applications update` |

Recipes are documented playbooks; **no surprise cron jobs** — the user wires the harness scheduler from `install/`.

---

## Auth & credential storage

### Day-to-day

`PLAYAOS_API_KEY` env or stored credential. Never written to skill files. CLI redacts key in all output/errors.

### Agentic OTP provisioning (`playaos login`)

```
1. playaos login --email me@camp.org
   → POST /api/auth/v1/otp/start  {email}
   ← {otpId, expiresIn}

2. Agent asks user: "Enter the 6-digit code from your email."
   playaos login --code 123456
   → POST /api/auth/v1/otp/verify  {otpId, code}
   ← {idToken, expiresAt, refreshToken?}

3. CLI calls GET /api/auth/v1/userinfo (bearer idToken)
   ← {orgId, role, email, ...}
   If multiple orgs → agent prompts which org to use.

4. CLI calls POST /api/orgs/{orgId}/api-keys (bearer idToken, requireOrgAccess)
   {name:"playaos-skill@<hostname>", scopes:["read"] | [...writes]}
   ← {rawKey:"pk_live_*", id}   ← shown once, stored immediately

5. CLI stores rawKey in credential store. idToken discarded.
```

`--allow-writes` flag on `login` → mints key with write scopes. Default = read-only. Scope enforcement happens **server-side** — write safety backed by key scope, not just a client flag.

### Credential storage

Priority order:
1. OS keyring (`keytar`-compatible) — macOS Keychain, libsecret/GNOME, Win Credential Manager.
2. `~/.config/playaos/credentials.json` (mode `0600`) — fallback where no keyring available.

CLI reads key at runtime; never caches in memory longer than the command invocation.

---

## Server contract (parallel playa-os PR)

Toolkit builds against a **mock** matching this spec. Flip to real when playa-os PR ships.

```
POST /api/auth/v1/otp/start
  Body: { email: string }
  Response 200: { otpId: string, expiresIn: number /* seconds */ }
  Response 429: { error: "rate_limited", retryAfter: number }

POST /api/auth/v1/otp/verify
  Body: { otpId: string, code: string }
  Response 200: { idToken: string, expiresAt: string, refreshToken?: string }
  Response 400: { error: "invalid_code" | "expired_code" | "max_attempts" }

POST /api/orgs/{orgId}/api-keys
  Header: Authorization: Bearer <idToken>
  Body: { name: string, scopes: ApiKeyScope[], expiresAt?: string | null }
  Response 200: { rawKey: string, id: string }
  Response 401/403: standard OAuth error
  # Wraps existing createApiKey db helper + requireOrgAccess gate.
  # Raw key returned once — server stores hash only.
```

Additional server requirements:
- OTP rate limit per email (e.g. 5/hr) + attempt lockout after N bad codes.
- `ApiKeyScope` server-side validation against `API_KEY_SCOPES` enum.
- `name` deduplicated or timestamped to prevent stale key accumulation.

---

## Error handling

| `ApiClientError` status | CLI exit | `code` field |
|------------------------|----------|--------------|
| 401/403 | 3 | `auth` |
| 404 | 4 | `not_found` |
| 429 | 5 | `rate_limit` + `retryAfter` |
| network/timeout | 1 | `network` |
| other | 1 | `api_error` |

Skill instructs agent: on exit 5, wait `retryAfter` seconds, retry once; on exit 3, run `playaos login`; on exit 1 (network), surface to user.

---

## Testing

| Layer | Approach |
|-------|----------|
| CLI unit | Mock `api-client` + fetch; assert command→endpoint, JSON contract, exit codes |
| OTP flow | Mock auth server matching contract spec; happy path + bad/expired code, multi-org |
| Write gate | Assert `--yes` / `PLAYAOS_ALLOW_WRITES` blocks without; scope enforcement at server |
| Export | Snapshot generated Hermes + OpenClaw layouts; run Hermes validator; lint OpenClaw |
| Cred store | Keyring stub + `0600` assertion + key-redaction in log output |
| E2E (gated) | Real `pk_live_*` read-only against staging camp (CI with secret) |

---

## Build & release

- TypeScript + `tsup` single bundle, ESM.
- `playaos` bin published to npm as a standalone package.
- Skills distributed git-installable + ClawHub submission.
- CLI version pinned to skill frontmatter `version` field — keep them in sync.

CI pipeline: typecheck → unit tests → build CLI → run exporters → validate packs → E2E (on tag).

---

## Milestones

Each milestone is independently shippable.

| Milestone | Deliverable | Unblocked? |
|-----------|-------------|------------|
| **M0** | Scaffold + CLI read commands + `@playa-os/api-client` dep + manual-key auth + basic SKILL.md export to both harnesses | Yes — start now |
| **M1** | Write commands + `--yes` / `PLAYAOS_ALLOW_WRITES` gate + recipes in `references/` | Yes |
| **M2** | `playaos login` OTP against mock server + keyring storage + export/install polish | Yes (mock) |
| **M3** | Flip mock → real when playa-os OTP + api-key endpoints ship | Blocked on playa-os PR |
| **M4** | Publish (npm + ClawHub + Hermes) + docs site | After M3 |

---

## Key decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Packaging | CLI + thin SKILL.md | Hermes/OpenClaw native pattern; hides API complexity |
| Client dep | `@playa-os/api-client` | Reuse typed client; avoid divergence |
| Skill format | Single `SKILL.md` source, exporters per harness | No duplicated prose |
| Auth | OTP provisioning + manual-key fallback | Agentic UX without blocking M0 |
| Write safety | `--yes`/`PLAYAOS_ALLOW_WRITES` client-side + server-side scope validation | Defense in depth |
| Cred storage | OS keyring + `~/.config/playaos/credentials.json` fallback | Portable, secure at rest |
| New API surface | Designed here, built parallel in playa-os | Toolkit builds against mock; unblocks M0–M2 |
