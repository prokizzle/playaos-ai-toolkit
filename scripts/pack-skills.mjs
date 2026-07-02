// Pack each exported agent-skill bundle into a distributable .tar.gz under
// dist/bundles/. Run after `pnpm export`. These tarballs are attached to the
// GitHub release (see .github/workflows/release.yml) so users can drop a skill
// into their agent without cloning the repo. Shells to `tar` to stay dep-free.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist/bundles");

// [harness, path of the exported skill dir relative to dist/]
const BUNDLES = [
  ["hermes", "hermes/productivity/playaos"],
  ["hermes", "hermes/productivity/playaos-public"],
  ["openclaw", "openclaw/playaos"],
  ["openclaw", "openclaw/playaos-public"],
];

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const [harness, rel] of BUNDLES) {
  const srcDir = join(ROOT, "dist", rel);
  if (!existsSync(srcDir)) {
    console.error(`Missing export: dist/${rel} — run \`pnpm export\` first.`);
    process.exit(1);
  }
  const skill = basename(rel);
  const outFile = join(OUT, `${harness}-${skill}.tar.gz`);
  // -C the skill dir's parent so the archive root is the skill folder itself.
  execFileSync("tar", ["-czf", outFile, "-C", dirname(srcDir), skill]);
  console.log(`packed → ${outFile}`);
}
