import { resolveClient } from "../lib/client.js";
import { parseFlags, parseIntStrict } from "../lib/args.js";
import { printOk, die, usageError } from "../lib/output.js";

const USAGE = "Usage: playaos reports summary [--year <year>]";

// A camp-sized rollup fits comfortably under this; it's a backstop against an
// API anomaly (e.g. nextCursor never going null) turning one command into an
// unbounded loop, not a real camp-size limit.
const MAX_PAGES = 50;
const PAGE_SIZE = 100;

/** Follows cursor pagination to collect every row, capped at MAX_PAGES for safety. */
async function fetchAllPages<T>(
  listPage: (cursor: string | undefined) => Promise<{ data: T[]; nextCursor: string | null }>,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, nextCursor } = await listPage(cursor);
    rows.push(...data);
    if (!nextCursor) return { rows, truncated: false };
    cursor = nextCursor;
  }
  return { rows, truncated: true };
}

function countBy<T>(rows: T[], key: (row: T) => string | null): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const bucket = key(row) ?? "unknown";
    counts[bucket] = (counts[bucket] ?? 0) + 1;
  }
  return counts;
}

/**
 * `playaos reports summary` (PLAYAAI-11) — a read-only rollup over dues, shifts, and
 * applications built entirely from existing client.dues/shifts/applications.list calls.
 * No new API route or MCP tool required.
 */
export async function reportsCommand(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (sub !== "summary") {
    usageError(`Unknown subcommand: reports ${sub ?? ""}. ${USAGE}`);
  }
  const values = parseFlags(rest, { year: { type: "string" } }, USAGE);
  // Matches the existing --year convention (shifts/dues/applications): a non-numeric
  // value is silently dropped rather than a usage error, so it falls back to unfiltered.
  const year = values.year ? (parseIntStrict(values.year as string) ?? undefined) : undefined;

  try {
    const client = resolveClient();
    const [dues, shifts, applications] = await Promise.all([
      fetchAllPages((cursor) => client.dues.list({ year, cursor, limit: PAGE_SIZE })),
      fetchAllPages((cursor) => client.shifts.list({ year, cursor, limit: PAGE_SIZE })),
      fetchAllPages((cursor) => client.applications.list({ year, cursor, limit: PAGE_SIZE })),
    ]);

    const shiftCoverage = shifts.rows.reduce(
      (acc, s) => {
        const isOpen = (s.maxSlots ?? Infinity) > (s.shiftSignups?.length ?? 0);
        if (isOpen) acc.open += 1;
        else acc.filled += 1;
        return acc;
      },
      { open: 0, filled: 0 },
    );

    printOk({
      year: year ?? null,
      dues: { total: dues.rows.length, byStatus: countBy(dues.rows, (d) => d.paymentStatus), truncated: dues.truncated },
      shifts: { total: shifts.rows.length, ...shiftCoverage, truncated: shifts.truncated },
      applications: {
        total: applications.rows.length,
        byStatus: countBy(applications.rows, (a) => a.status),
        truncated: applications.truncated,
      },
    });
  } catch (err) {
    die(err);
  }
}
