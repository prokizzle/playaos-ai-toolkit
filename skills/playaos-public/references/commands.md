# PlayaOS CLI — Public Command Reference

This is the **public gift-layer** subset of the `playaos` CLI: no camp API key. Read
commands are anonymous; write commands act as your personal account. For camp
operations (members, applications, dues, shifts) see the full `playaos` skill.

## Global env vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PLAYAOS_USER_KEY` | Public write commands only | — | Personal account key (`pk_user_*`) from https://playaos.app/dashboard/developer |
| `PLAYAOS_API_URL` | No | `https://api.playaos.app` | API base URL |

Public **read** commands need no key — they hit `$PLAYAOS_API_URL/api/public/*` anonymously.
Public **write** commands send `Authorization: Bearer $PLAYAOS_USER_KEY` to `$PLAYAOS_API_URL/api/public/*`, acting as your gift-layer account.

## Public read commands (no API key)

These hit the public gift-layer API (`/api/public/*`). No key is required; the endpoints
are IP-rate-limited (429 → exit 5).

### `playaos events list`

List public Burning Man events. Returns the full feed; filter client-side.

```sh
playaos events list
```

### `playaos art list`

List public Burning Man art installations. Returns the full feed; filter client-side.

```sh
playaos art list
```

### `playaos packing list`

The canonical public packing list (categories of suggested items).

```sh
playaos packing list
```

### `playaos packing catalog`

Browse the crowdsourced packing catalog (community-voted items, sorted by score).

```sh
playaos packing catalog [--category <category>]
```

### `playaos directory list`

Browse the public camp directory. Both flags are optional server-side filters.

```sh
playaos directory list [--community <slug>] [--q <query>]
```

- `--community` filters by community slug.
- `--q` is a fuzzy name search.

### `playaos marketplace search`

Search public marketplace listings.

```sh
playaos marketplace search [--category <category>] [--q <query>] [--limit <n>] [--offset <n>]
```

- `--category` and `--q` (full-text search) are server-side filters.
- `--limit` (default 50, max 100) and `--offset` paginate. A non-numeric value is dropped.

## Public write commands (require `PLAYAOS_USER_KEY`)

These act as your personal gift-layer account via a `pk_user_*` key. They POST to
`/api/public/*` and are IP-rate-limited (429 → exit 5).

### `playaos marketplace post`

Create a marketplace listing as your account.

```sh
playaos marketplace post --category <category> --title <title> --body <body> --reply-email <email> \
  [--price <n>] [--location <l>] [--subcategory <s>]
```

- `--category`, `--title`, `--body`, `--reply-email` are required.
- `--price` is whole dollars (integer). Returns `{ "id": "<listingId>" }`.

### `playaos packing vote`

Up- or down-vote a crowdsourced catalog item (get IDs from `packing catalog`).

```sh
playaos packing vote --item <catalogItemId> --up
playaos packing vote --item <catalogItemId> --down
```

- Exactly one of `--up` / `--down` is required. Your vote is changeable, not stackable.

### `playaos packing add`

Add an item to your personal packing list.

```sh
playaos packing add --name <name> --category <category> [--qty <n>]
```

- `--name` and `--category` are required; `--qty` defaults to 1. Returns `{ "id": "<itemId>" }`.

## Notes on output

- Success prints `{ "ok": true, "data": <array|object> }` to stdout.
- Failure prints `{ "ok": false, "error": { "code", "message", "status" } }` to stderr.
- An unknown command, unknown flag, valueless flag, or stray positional is a usage error (exit 2).
- List commands return the full set; pagination (`--limit`/`--cursor`) is not yet available for most lists (PLA-779).
