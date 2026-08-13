# PlayaOS CLI — Command Reference

## Global env vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PLAYAOS_API_KEY` | Camp commands only | — | Camp Bearer key (`pk_live_*`/`pk_test_*`) from `https://app.playaos.app/orgs/<orgId>/developer` |
| `PLAYAOS_USER_KEY` | Public write commands only | — | Personal account key (`pk_user_*`) from https://playaos.app/dashboard/developer |
| `PLAYAOS_API_URL` | No | `https://api.playaos.app` | API base URL |

Most camp commands send `Authorization: Bearer $PLAYAOS_API_KEY` to `$PLAYAOS_API_URL/api/v1/*`.
A few (`commitments list`, `waivers active`, `waivers status`, `waivers signed-pdf`) instead use the API's
embed surface: `X-Camp-Key: $PLAYAOS_API_KEY` header plus a `camp_key` query param, to
`$PLAYAOS_API_URL/api/embed/v1/*` — same camp key, different wire format, invisible from
the CLI's output contract either way.
Public **read** commands need no key — they hit `$PLAYAOS_API_URL/api/public/*` anonymously.
Public **write** commands send `Authorization: Bearer $PLAYAOS_USER_KEY` to `$PLAYAOS_API_URL/api/public/*`, acting as your gift-layer account.

**Camp commands are read-only in this CLI.** Camp writes (approve applicant, shift signup,
collect dues, send email) go through the MCP surface (ADR 072) rather than a
`PLAYAOS_ALLOW_WRITES` CLI gate. Public gift-layer writes (marketplace post, packing
vote/add) are available now via `PLAYAOS_USER_KEY`.

A key in the wrong slot (`pk_user_*` in `PLAYAOS_API_KEY`, or an org key in
`PLAYAOS_USER_KEY`) is rejected client-side before any request goes out, with a usage
error naming the mismatch and the correct URL.

## Setup commands (no key required)

### `playaos setup`

Prints the org and personal key-creation URLs plus the tier table. If a valid camp key
is already configured, resolves the real org-scoped URL (`/orgs/<orgId>/developer`)
instead of the generic org picker.

```sh
playaos setup
playaos setup --open   # also open both URLs in the default browser (best-effort)
```

### `playaos auth test`

Validates whichever of `PLAYAOS_API_KEY` / `PLAYAOS_USER_KEY` are set and reports tier +
scope for each. Exits 0 if at least one configured key is valid; exits 3 only when none
of the configured keys are valid.

```sh
playaos auth test
```

## Camp commands (require `PLAYAOS_API_KEY`)

### `playaos org get`

Returns the camp org config (name, slug, settings, features, plan, branding).

```sh
playaos org get
```

### `playaos members list`

List camp members. All flags optional.

```sh
playaos members list [--status <status>] [--role <role>] [--cursor <c>] [--limit <n>]
```

- `--role` accepts `member`, `admin`, `applicant`, or `super_admin`.
- `--status` filters by member status.
- `--cursor`/`--limit` page the results (see [Pagination](#pagination)).

### `playaos members get <id>`

Get a single member by profile ID.

```sh
playaos members get abc-123
```

### `playaos applications list`

List membership applications.

```sh
playaos applications list [--status <status>] [--year <year>] [--cursor <c>] [--limit <n>]
```

- `--status` accepts `draft`, `pending`, `invite_sent`, `interview_scheduled`,
  `interviewed`, `approved`, `waitlisted`, `rejected`.
- `--year` filters by application year (e.g. `2025`).
- `--cursor`/`--limit` page the results (see [Pagination](#pagination)).

### `playaos dues list`

List dues rows (per member, per year): `paymentStatus`, `amountOwed`, `amountPaid`, `balance`.

```sh
playaos dues list [--user <uuid>] [--year <year>] [--status <unpaid|partial|paid>] [--cursor <c>] [--limit <n>]
```

- `--user`, `--year`, and `--status` (`paymentStatus`) are all server-side filters.
- `--cursor`/`--limit` page the results (see [Pagination](#pagination)).

### `playaos shifts list`

List shifts with their type and signup list.

```sh
playaos shifts list [--year <year>] [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>] [--published] [--open] [--cursor <c>] [--limit <n>]
```

- `--year`, `--from`, `--to`, and `--published` (published shifts only) are server-side filters.
- `--open` (shifts with at least one open slot) filters **client-side** (PLAYAAI-1: the
  live API 500s on the server-side `openOnly` param) — the CLI fetches the page and
  filters it locally, so a page can return fewer rows than `--limit` when `--open` narrows it.
- `--cursor`/`--limit` page the results (see [Pagination](#pagination)).

### `playaos reports summary`

A read-only rollup over dues, shifts, and applications — no new API route, just the
existing list calls run together and paginated internally.

```sh
playaos reports summary [--year <year>]
```

```json
{
  "ok": true,
  "data": {
    "year": 2025,
    "dues": { "total": 42, "byStatus": { "paid": 30, "partial": 5, "unpaid": 7 }, "truncated": false },
    "shifts": { "total": 18, "open": 6, "filled": 12, "truncated": false },
    "applications": { "total": 9, "byStatus": { "pending": 4, "approved": 5 }, "truncated": false }
  }
}
```

- `--year` filters all three lists; omit for all years.
- Each of the three sub-objects follows cursor pagination internally (up to 50 pages of
  100 rows) to give a complete rollup, not just the first page. `truncated: true` means
  that cap was hit — treat the counts as a lower bound in that case.

### `playaos commitments list`

Admin-configured commitment definitions (per org + year) — the fields the apply form
renders and validates against.

```sh
playaos commitments list
```

### `playaos waivers active`

The active liability waiver for the org's current year.

```sh
playaos waivers active
```

### `playaos waivers status`

Whether a given application has signed the active waiver.

```sh
playaos waivers status --application <applicationId>
```

- `--application` is required. (The member-self variant, scoped by a personal access
  token instead of an application id, isn't reachable from this CLI — it needs an
  auth flow this CLI doesn't have.)

### `playaos waivers signed-pdf`

A short-lived download URL for a completed waiver signature's PDF. Get `signatureId`
from `waivers status`'s response once signed.

```sh
playaos waivers signed-pdf <signatureId> [--application <applicationId>]
```

- `<signatureId>` is required.

### `playaos payments page`

The payment page/link for a specific member's dues.

```sh
playaos payments page <memberId> [--dues-collection <collectionId>]
```

- `<memberId>` is required. `--dues-collection` scopes to a specific dues collection;
  omit for the member's current one.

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

## Pagination

Camp list commands (`members`, `applications`, `dues`, `shifts`) are cursor-paginated:

- `--limit <n>` caps the page size (1–100, default 50).
- Each response includes `nextCursor` — a token, or `null` on the last page.
- Pass that token back as `--cursor <c>` to fetch the next page.
