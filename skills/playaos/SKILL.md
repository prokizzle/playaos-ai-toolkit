---
name: playaos
description: >
  Operate a Burning Man camp via the PlayaOS API — query members,
  applications, dues, shifts, and org info using the playaos CLI. Also browse
  the public gift layer (events, art, packing list, camp directory, marketplace)
  with no API key.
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

Public gift-layer commands need **no** `PLAYAOS_API_KEY` (they hit `/api/public/*`):

```sh
playaos events list                              # public Burning Man events
playaos art list                                 # public art installations
playaos packing list                             # canonical packing list
playaos directory list --community brc --q waffle # public camp directory
playaos marketplace search --category for_sale --q bike  # public marketplace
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

## Known limitations (M0)

- `dues list --status` and `shifts list --open` filter **client-side**: the CLI fetches
  the full list and filters locally, because the API does not yet expose those filters
  (tracked in PLA-777 and PLA-778). Results are correct but the full list crosses the wire.
- **No pagination.** List commands return the entire set; there are no `--limit`/`--cursor`
  flags yet (PLA-779).
- **Read-only.** Write actions (approve applicant, shift signup, collect dues, send email)
  land in M1 behind a `PLAYAOS_ALLOW_WRITES` gate.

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
