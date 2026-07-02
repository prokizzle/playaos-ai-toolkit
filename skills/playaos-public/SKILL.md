---
name: playaos-public
description: >
  Browse the PlayaOS public gift layer with no API key — Burning Man events,
  art installations, the canonical packing list, the community-voted packing
  catalog, the public camp directory, and the public marketplace. Optionally set
  a personal pk_user_* key to post marketplace listings, vote on packing catalog
  items, and manage your own packing list.
license: MIT
version: 0.1.0
metadata:
  category: productivity
  requires_env: []
---

# PlayaOS (public gift layer)

Use this skill to browse Burning Man's public gift layer through the `playaos` CLI —
events, art, the packing list, the community packing catalog, the camp directory, and
the public marketplace. **No API key or account is required** for any read command.

## Setup

Install the CLI:

```sh
npm install -g @playaos/cli
```

That's it — read commands work with no key. To point at a self-hosted API, set the
optional base URL (defaults to `https://api.playaos.app`):

```sh
export PLAYAOS_API_URL=https://api.playaos.app  # optional
```

## When to use

- Someone wants to browse Burning Man events, art, or the packing list.
- Looking up camps in the public directory, or searching the public marketplace.
- Posting to the marketplace, voting on packing items, or building a personal packing
  list — the optional write commands below (a free personal key, no camp needed).

## Public read commands (no key)

Every command prints JSON to stdout on success and exits non-zero on failure. These hit
`/api/public/*` anonymously and are IP-rate-limited (429 → exit 5).

```sh
playaos events list                              # public Burning Man events
playaos art list                                 # public art installations
playaos packing list                             # canonical packing list
playaos packing catalog --category Health        # community-voted packing catalog
playaos directory list --community brc --q waffle # public camp directory
playaos marketplace search --category for_sale --q bike  # public marketplace
```

## Optional: post as your account (`PLAYAOS_USER_KEY`)

The gift layer's write actions run as your personal account via a `pk_user_*` key from
https://playaos.app/dashboard/developer. This is optional — set it only to post:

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

## Error handling

| Exit code | Meaning | Action |
|-----------|---------|--------|
| 0 | Success | Parse stdout JSON |
| 1 | Network/API error | Surface to user |
| 2 | Usage | Fix the command |
| 3 | Auth (401/403) | Only for writes — check `PLAYAOS_USER_KEY` |
| 4 | Not found (404) | Verify the ID exists |
| 5 | Rate limit (429) | Wait `error.retryAfter` seconds, retry once |

## Notes

- **Read commands need no key.** Only the `marketplace post` / `packing vote` / `packing add`
  write commands require `PLAYAOS_USER_KEY`.
- Camp operations (members, applications, dues, shifts) are **not** in this skill — they
  need a camp key (`PLAYAOS_API_KEY`) and live in the full `playaos` skill.
- **No pagination** on most lists yet (`marketplace search` accepts `--limit`/`--offset`).

## See also

- `references/commands.md` — full command and flag reference
</content>
