import { join } from "node:path";
import { readSkill, writeSkill, ROOT } from "./skill.js";

// OpenClaw uses a flat frontmatter without a category field.
const { meta, body } = readSkill();
const frontmatter = `---
name: ${meta.name}
description: >
  ${meta.description}
version: ${meta.version}
license: ${meta.license}
requires_env:
${meta.requiresEnv.map((e) => `  - ${e}`).join("\n")}
---`;

const outDir = join(ROOT, "dist/openclaw/playaos");
writeSkill(outDir, frontmatter, body);
console.log(`OpenClaw skill exported → ${join(outDir, "SKILL.md")}`);
