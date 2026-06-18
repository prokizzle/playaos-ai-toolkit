import { join } from "node:path";
import { readSkill, writeSkill, ROOT } from "./skill.js";

// Hermes wants a flat frontmatter (category + requires_env at the top level).
const { meta, body } = readSkill();
const frontmatter = `---
name: ${meta.name}
description: >
  ${meta.description}
version: ${meta.version}
license: ${meta.license}
category: ${meta.category}
requires_env:
${meta.requiresEnv.map((e) => `  - ${e}`).join("\n")}
---`;

const outDir = join(ROOT, "dist/hermes/productivity/playaos");
writeSkill(outDir, frontmatter, body);
console.log(`Hermes skill exported → ${join(outDir, "SKILL.md")}`);
