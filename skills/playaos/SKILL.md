---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org info using the playaos CLI. Also browse
  the public gift layer (events, art, packing list, camp directory, marketplace)
  with no API key, and — with a personal pk_user_* key — post marketplace
  listings, vote on packing catalog items, and manage your packing list.
license: MIT
version: 0.1.0
metadata:
  category: productivity
  requires_env:
    - PLAYAOS_API_KEY
---

# PlayaOS

Use this skill to answer questions about camp membership, applications, dues, and
shifts via the `playaos` CLI. M0 covers read-only commands; write actions arrive in M1.

## Setup

Install the CLI:

```sh
npm install -g @playaos/cli
```

Set your API key (from https://playaos.app/developer):

```sh
export PLAYAOS_API_KEY=pk_live_your_key_here
export PLAYAOS_API_URL=https://your-camp.api.playaos.app  # optional; defaults to https://api.playaos.app
```

## When to use

- User asks about member status, dues balances, shift coverage, or applications.
- Reporting and triage: who is unpaid, which shifts still have open slots, which
  applications are pending review.

## Core workflow

Every command prints JSON to stdout on success and exits non-zero on failure.

```sh
playaos org get                                  # camp config
playaos members list --status active             # filter members by status/role
playaos members get <id>                         # one member by id
playaos applications list --status pending        # applications by status/year
playaos dues list --status unpaid                # dues rows (see note below)
playaos shifts list --open                       # shifts with open slots (see note below)
```

Public **read** commands need **no** key (they hit `/api/public/*`):

```sh
playaos events list                              # public Burning Man events
playaos art list                                 # public art installations
playaos packing list                             # canonical packing list
playaos packing catalog --category Health        # crowdsourced, community-voted catalog
playaos directory list --community brc --q waffle # public camp directory
playaos marketplace search --category for_sale --q bike  # public marketplace
```

Public **write** commands act as your account via a personal `pk_user_*` key in
`PLAYAOS_USER_KEY` (from https://playaos.app/dashboard/developer):

```sh
export PLAYAOS_USER_KEY=pk_user_your_key_here
playaos marketplace post --category free --title "Free bike" --body "Come get it" --reply-email me@example.com
playaos packing vote --item <catalogItemId> --up
playaos packing add --name Tent --category Shelter --qty 1
```

## Output contract

Success (stdout):

```json
{ "ok": true, "data": <array or object> }
```

Failure (stderr):

```json
{ "ok": false, "error": { "code": "<string>", "message": "<string>", "status": <number> } }
```

Parse `data` on exit 0. On a non-zero exit, read `error.code` and `error.message`.

## Pagination & filters

- `dues list --status` and `shifts list --open` filter **server-side** — only the matching
  rows cross the wire.
- Camp list commands (`members`, `applications`, `dues`, `shifts`) support cursor
  **pagination**: pass `--limit <n>` (1–100) and page with `--cursor <c>`. Each response
  includes `nextCursor` (a token, or `null` on the last page) — feed it back as `--cursor`.

## Known limitations (M0)

- **Camp commands are read-only.** Camp write actions (approve applicant, shift signup,
  collect dues, send email) land in M1 behind a `PLAYAOS_ALLOW_WRITES` gate. Public
  gift-layer writes (marketplace post, packing vote/add) are available now via `PLAYAOS_USER_KEY`.

## Error handling

| Exit code | Meaning | Action |
|-----------|---------|--------|
| 0 | Success | Parse stdout JSON |
| 1 | Network/API error | Surface to user |
| 2 | Usage | Fix the command or set `PLAYAOS_API_KEY` |
| 3 | Auth (401/403) | Check `PLAYAOS_API_KEY` |
| 4 | Not found (404) | Verify the ID exists |
| 5 | Rate limit (429) | Wait `error.retryAfter` seconds, retry once |

## See also

- `references/commands.md` — full command and flag reference
