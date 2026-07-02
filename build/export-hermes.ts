import { join } from "node:path";
import { readSkill, renderRequiresEnv, writeSkill, ROOT } from "./skill.js";

// The camp skill (needs PLAYAOS_API_KEY) and the no-key public gift-layer variant.
const SKILLS = ["playaos", "playaos-public"] as const;

// Hermes wants a flat frontmatter (category + requires_env at the top level).
for (const name of SKILLS) {
  const { meta, body } = readSkill(name);
  const frontmatter = `---
name: ${meta.name}
description: >
  ${meta.description}
version: ${meta.version}
license: ${meta.license}
category: ${meta.category}
${renderRequiresEnv(meta.requiresEnv)}
---`;

  const outDir = join(ROOT, `dist/hermes/productivity/${meta.name}`);
  writeSkill(outDir, frontmatter, body, name);
  console.log(`Hermes skill exported → ${join(outDir, "SKILL.md")}`);
}
