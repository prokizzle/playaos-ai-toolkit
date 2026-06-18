# PlayaOS CLI — Command Reference

## Global env vars

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PLAYAOS_API_KEY` | Yes | — | Bearer API key (`pk_live_*`) from the developer page |
| `PLAYAOS_API_URL` | No | `https://api.playaos.app` | Per-camp API base URL |

The CLI sends `Authorization: Bearer $PLAYAOS_API_KEY` to `$PLAYAOS_API_URL/api/v1/*`.

## Read commands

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

## Notes on output

- Success prints `{ "ok": true, "data": <array|object> }` to stdout.
- Failure prints `{ "ok": false, "error": { "code", "message", "status" } }` to stderr.
- An unknown command, unknown flag, valueless flag, or stray positional is a usage error (exit 2).
- List commands return the full set; pagination (`--limit`/`--cursor`) is not yet available (PLA-779).
