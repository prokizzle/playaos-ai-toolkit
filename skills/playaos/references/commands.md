# PlayaOS CLI — Command Reference

## Global env vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PLAYAOS_API_KEY` | Camp commands only | — | Camp Bearer key (`pk_live_*`) from https://playaos.app/developer |
| `PLAYAOS_USER_KEY` | Public write commands only | — | Personal account key (`pk_user_*`) from https://playaos.app/dashboard/developer |
| `PLAYAOS_API_URL` | No | `https://api.playaos.app` | API base URL |

Camp commands send `Authorization: Bearer $PLAYAOS_API_KEY` to `$PLAYAOS_API_URL/api/v1/*`.
Public **read** commands need no key — they hit `$PLAYAOS_API_URL/api/public/*` anonymously.
Public **write** commands send `Authorization: Bearer $PLAYAOS_USER_KEY` to `$PLAYAOS_API_URL/api/public/*`, acting as your gift-layer account.

## Camp commands (require `PLAYAOS_API_KEY`)

### `playaos org get`

Returns the camp org config (name, slug, settings, features, plan, branding).

```sh
playaos org get
```

### `playaos members list`

List camp members. All flags optional.

```sh
playaos members list [--status <status>] [--role <role>]
```

- `--role` accepts `member`, `admin`, `applicant`, or `super_admin`.
- `--status` filters by member status.

### `playaos members get <id>`

Get a single member by profile ID.

```sh
playaos members get abc-123
```

### `playaos applications list`

List membership applications.

```sh
playaos applications list [--status <status>] [--year <year>]
```

- `--status` accepts `draft`, `pending`, `invite_sent`, `interview_scheduled`,
  `interviewed`, `approved`, `waitlisted`, `rejected`.
- `--year` filters by application year (e.g. `2025`).

### `playaos dues list`

List dues rows (per member, per year): `paymentStatus`, `amountOwed`, `amountPaid`, `balance`.

```sh
playaos dues list [--user <uuid>] [--year <year>] [--status <paymentStatus>]
```

- `--user` and `--year` are server-side filters.
- `--status` is a **client-side** filter on `paymentStatus` (case-insensitive). The CLI
  fetches the full list and filters locally, because the API has no server-side dues
  status filter yet (PLA-777).

### `playaos shifts list`

List shifts with their type and signup list.

```sh
playaos shifts list [--year <year>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open]
```

- `--year`, `--from`, `--to`, and `--published` (published shifts only) are server-side filters.
- `--open` is a **client-side** filter: keeps shifts where `maxSlots` exceeds the number of
  signups (a null `maxSlots` is treated as unbounded). The API has no open-slot filter yet (PLA-778).

## Public commands (no API key)

These hit the public gift-layer API (`/api/public/*`). No `PLAYAOS_API_KEY` is
required; the endpoints are IP-rate-limited (429 → exit 5).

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
- List commands return the full set; pagination (`--limit`/`--cursor`) is not yet available (PLA-779).
