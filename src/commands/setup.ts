import { spawn } from "node:child_process";
import {
  ORG_DEVELOPER_URL,
  USER_DEVELOPER_URL,
  detectKeyTier,
  resolvePublicBaseUrl,
} from "../lib/auth.js";
import { resolveClient } from "../lib/client.js";
import { parseFlags } from "../lib/args.js";
import { printOk } from "../lib/output.js";

const USAGE = "Usage: playaos setup [--open]";

const TIER_TABLE = [
  {
    tier: "org",
    keyPrefix: "pk_live_* / pk_test_*",
    env: "PLAYAOS_API_KEY",
    unlocks: "camp ops: org, members, applications, dues, shifts",
  },
  {
    tier: "personal",
    keyPrefix: "pk_user_*",
    env: "PLAYAOS_USER_KEY",
    unlocks: "public gift-layer writes: marketplace post, packing vote/add",
  },
];

/**
 * Best-effort browser open. A missing `open`/`xdg-open`/`start` (headless box,
 * container) must not fail the command — the URL is already in the printed
 * data, so this is a convenience, not the source of truth.
 */
function openBrowser(url: string): void {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  try {
    spawn(cmd, [url], { stdio: "ignore", detached: true, shell: process.platform === "win32" }).unref();
  } catch {
    // best-effort only
  }
}

/**
 * Prints both key-creation URLs + the tier table (PLAYAAI-13). When a valid
 * org key is already configured, resolves the real org-scoped developer URL
 * (`/orgs/<orgId>/developer`) instead of the generic org picker.
 */
export async function setupCommand(args: string[]): Promise<void> {
  const values = parseFlags(args, { open: { type: "boolean" } }, USAGE);
  const shouldOpen = Boolean(values.open);

  let orgKeyUrl: string = ORG_DEVELOPER_URL;
  let orgName: string | null = null;
  const campKey = process.env.PLAYAOS_API_KEY?.trim();
  if (campKey && detectKeyTier(campKey) !== "user") {
    try {
      const org = await resolveClient().org.get();
      orgKeyUrl = `https://app.playaos.app/orgs/${org.id}/developer`;
      orgName = org.name;
    } catch {
      // Key present but not resolvable yet (invalid/expired) — fall back to the generic URL.
    }
  }

  if (shouldOpen) {
    openBrowser(orgKeyUrl);
    openBrowser(USER_DEVELOPER_URL);
  }

  printOk({
    org: { name: orgName, keyUrl: orgKeyUrl },
    personal: { keyUrl: USER_DEVELOPER_URL },
    tierTable: TIER_TABLE,
    apiUrl: resolvePublicBaseUrl(),
    opened: shouldOpen,
  });
}
