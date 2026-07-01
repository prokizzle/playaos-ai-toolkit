import { parseArgs } from "node:util";
import type { ParseArgsConfig } from "node:util";
import { usageError } from "./output.js";

type Options = NonNullable<ParseArgsConfig["options"]>;
type Values = Record<string, string | boolean | (string | boolean)[] | undefined>;

/**
 * Strict flag parsing. A valueless flag (e.g. `--status` with no value), an
 * unknown flag, or a stray positional is reported as a usage error (exit 2)
 * rather than being silently coerced to a boolean `true` and leaking into a
 * request or a client-side filter. `usage` is appended to keep the message
 * actionable.
 */
export function parseFlags(args: string[], options: Options, usage: string): Values {
  try {
    const { values } = parseArgs({ args, options, strict: true, allowPositionals: false });
    return values as Values;
  } catch (err) {
    usageError(`${err instanceof Error ? err.message : String(err)} — ${usage}`);
  }
}

/**
 * Like parseFlags but for subcommands that take positional arguments (e.g.
 * `members get <id>`). Still strict, so an unknown/flag-like token such as
 * `--help` is a usage error rather than being mistaken for a positional.
 */
export function parseStrict(
  args: string[],
  options: Options,
  usage: string,
): { values: Values; positionals: string[] } {
  try {
    const { values, positionals } = parseArgs({ args, options, strict: true, allowPositionals: true });
    return { values: values as Values, positionals };
  } catch (err) {
    usageError(`${err instanceof Error ? err.message : String(err)} — ${usage}`);
  }
}

/**
 * Parse a whole non-negative integer, or return null. Unlike parseInt, it
 * rejects partial/decimal input ("1.5", "10abc", "2x") rather than silently
 * truncating — write commands must not corrupt a price/qty a user fat-fingered.
 */
export function parseIntStrict(raw: string): number | null {
  return /^\d+$/.test(raw.trim()) ? Number(raw) : null;
}
