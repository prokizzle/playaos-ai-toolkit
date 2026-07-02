import { join } from "node:path";
import { readSkill, renderRequiresEnv, writeSkill, ROOT } from "./skill.js";

// The camp skill (needs PLAYAOS_API_KEY) and the no-key public gift-layer variant.
const SKILLS = ["playaos", "playaos-public"] as const;

// OpenClaw uses a flat frontmatter without a category field.
for (const name of SKILLS) {
  const { meta, body } = readSkill(name);
  const frontmatter = `---
name: ${meta.name}
description: >
  ${meta.description}
version: ${meta.version}
license: ${meta.license}
${renderRequiresEnv(meta.requiresEnv)}
---`;

  const outDir = join(ROOT, `dist/openclaw/${meta.name}`);
  writeSkill(outDir, frontmatter, body, name);
  console.log(`OpenClaw skill exported → ${join(outDir, "SKILL.md")}`);
}
