---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS MCP — members, applications,
  dues, shifts, org info, packing list, and discovery tools.
license: MIT
version: 0.2.0
metadata:
  category: productivity
  requires_env:
    - PLAYAOS_API_KEY
---

# PlayaOS

Use this skill to operate PlayaOS through its agent surfaces. **The MCP server is the
primary surface** (ADR 072): tools are auto-discovered by MCP-capable hosts (Hermes, Claude,
Codex, OpenClaw) as `mcp_playaos_*`. The `playaos` CLI is a thin human/ops wrapper over the
same API client for terminals, cron, and non-MCP harnesses.

## Setup

### Key tiers (get these right — the two doors are different)

| Key | Scope | Created at |
|---|---|---|
| `pk_live_*` / `pk_test_*` | **Org/camp** data + writes (members, dues, shifts, applications, org) | `https://app.playaos.app/orgs/<orgId>/developer` |
| `pk_user_*` | **Personal/public** surfaces (packing list, marketplace, events, camp directory) | `https://playaos.app/dashboard/developer` |

If you don't know your org id yet, run `playaos setup` — it prints both key-creation URLs
(resolving the org-scoped one automatically once a valid camp key is set) plus the tier
table above, and can open them in a browser with `--open`.

Set the key in your environment:

```sh
export PLAYAOS_API_KEY=pk_live_your_key_here    # org key for camp ops
# personal key only if you need packing/marketplace with a user identity
```

A key in the wrong slot (e.g. a `pk_user_*` key in `PLAYAOS_API_KEY`) fails fast with a
usage error naming the tier mismatch and the correct URL, rather than a generic
"Malformed API key".

### Connect the MCP (agents — primary path)

```yaml
# Hermes config.yaml → mcp_servers
playaos:
  url: https://api.playaos.app/mcp
  headers:
    Authorization: "Bearer <pk_live_* or pk_user_*>"
```

### Install the CLI (terminals/ops — fallback path)

```sh
npm install -g @playaos/cli
export PLAYAOS_API_URL=https://api.playaos.app   # optional; this is the default
playaos setup                 # print both key-creation URLs + tier table
playaos setup --open          # ...and open them in the default browser
playaos auth test             # validate configured key(s), report tier + scope
```

## When to use

- Camp ops: member status, dues balances, shift coverage, pending applications, org config.
- Packing: official packing template, personal packing list, item statuses.
- Discovery: events, art, theme camps, camp directory, marketplace, playa stats.
- Reporting and triage: who is unpaid, which shifts still have open slots, which
  applications are pending review.

## Core workflow — MCP (primary)

### Camp ops (org key: `pk_live_*`)

- `playaos_list_members` / `playaos_get_member` — member profiles, filter by role/status
- `playaos_list_dues` — dues rows + per-user status
- `playaos_list_applications` — applications, filter by status/year
- `playaos_list_shifts` / `playaos_camp_shifts` — shift schedule with signups
- `playaos_get_org` — camp config (name, slug, plan, feature flags)
- Writes: `playaos_update_application` (approve/reject/waitlist), `playaos_approve_member`,
  `playaos_signup_shift`, `playaos_collect_dues` (payment link), `playaos_send_email`

### Packing (personal key: `pk_user_*`)

- `playaos_get_packing_template` — official curated packing list (grouped, shelter-aware)
- `playaos_my_packing_list` — the user's personal list with statuses
- `playaos_set_packing_item_status` — set `have` / `need` / `nope` / `packed` by slug
- `playaos_add_packing_item`, `playaos_vote_packing_item`, packing sources join/leave

### Discovery & marketplace (public layer)

- `playaos_list_events`, `playaos_list_art`, `playaos_list_bm_camps`,
  `playaos_list_camp_directory`, `playaos_playa_stats`, `playaos_similar_camps/events`
- `playaos_search_listings`, `playaos_create_listing`, `playaos_my_listings`

## Core workflow — CLI (fallback)

Every command prints JSON to stdout on success and exits non-zero on failure.

```sh
playaos setup [--open]                           # key-creation URLs + tier table (no key needed)
playaos auth test                                # validate configured key(s), report tier + scope
playaos org get                                  # camp config
playaos members list --status active             # filter members by status/role
playaos members get <id>                         # one member by id
playaos applications list --status pending        # applications by status/year
playaos dues list --status unpaid                # dues rows
playaos shifts list --open                       # shifts with open slots (see bug note)
playaos reports summary                          # dues/shifts/applications rollup
playaos commitments list                         # commitment definitions (per org + year)
playaos waivers active                           # this year's active waiver
playaos waivers status --application <id>        # has an application signed the waiver
playaos waivers signed-pdf <signatureId>         # download URL for a signed waiver PDF
playaos payments page <memberId>                 # a member's payment page/link
```

## Error handling

### MCP

Tool results come back as JSON; on failure the result contains an `isError` flag and a text
payload (e.g. `Malformed API key`). Check the key tier matches the tool family
(org vs personal) before retrying.

### CLI (exit codes)

| Exit | Meaning | Action |
|------|---------|--------|
| 0 | Success | Parse stdout JSON |
| 1 | Network/API error | Surface to user |
| 2 | Usage | Fix the command or set `PLAYAOS_API_KEY` |
| 3 | Auth (401/403) | Check `PLAYAOS_API_KEY` + tier |
| 4 | Not found (404) | Verify the ID exists |
| 5 | Rate limit (429) | Wait `error.retryAfter`, retry once |

## Known limitations

- **Write rate limit:** batch writes too fast return "You're writing too fast. Wait a moment
  and try again." Space write calls ~2.5s apart.
- `playaos shifts list --open` filters client-side (PLAYAAI-1: the live API 500s on the
  server-side `openOnly` param) — a page can return fewer rows than `--limit` when `--open`
  narrows it.
- CLI parity with the MCP surface is tracked in PLAYAAI-2..14; MCP is always current.

## See also

- `references/commands.md` — full CLI command and flag reference
