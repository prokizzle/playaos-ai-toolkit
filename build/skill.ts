import { readFileSync, mkdirSync, writeFileSync, cpSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILLS_DIR = join(ROOT, "skills");
/** Absolute path to a named skill directory (e.g. "playaos", "playaos-public"). */
export const skillDir = (name: string): string => join(SKILLS_DIR, name);
/** Back-compat alias for the canonical camp skill directory. */
export const SKILL_DIR = skillDir("playaos");

export interface SkillMeta {
  name: string;
  description: string;
  version: string;
  license: string;
  category: string;
  requiresEnv: string[];
}

/** Parse raw "---\nfrontmatter\n---\nbody" text. Pure, so it is unit-testable. */
export function parseFrontmatter(raw: string, skillName = "playaos"): { meta: SkillMeta; body: string } {
  // Strip a leading BOM and normalise CRLF so the line-based parsing below is
  // robust to Windows checkouts / BOM-inserting editors.
  const src = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const m = src.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n([\s\S]*)$/);
  if (!m) throw new Error(`skills/${skillName}/SKILL.md: missing or malformed frontmatter`);
  return { meta: parseMeta(m[1]), body: m[2] };
}

/** Read a named skill and parse its frontmatter into a structured meta object. */
export function readSkill(skillName = "playaos"): { meta: SkillMeta; body: string } {
  return parseFrontmatter(readFileSync(join(skillDir(skillName), "SKILL.md"), "utf8"), skillName);
}

function parseMeta(fm: string): SkillMeta {
  const topScalar = (key: string): string | undefined =>
    fm.match(new RegExp(`^${key}:[ \\t]*(.+)$`, "m"))?.[1]?.trim();

  return {
    name: topScalar("name") ?? "playaos",
    description: foldedDescription(fm) ?? topScalar("description") ?? "",
    version: topScalar("version") ?? "0.1.0",
    license: topScalar("license") ?? "MIT",
    // category lives under metadata: — anchor to it so a stray "category:" in the
    // description can't be picked up. Single line, so .+ stops at the newline.
    category: fm.match(/metadata:[\s\S]*?category:[ \t]*(.+)/)?.[1]?.trim() ?? "productivity",
    requiresEnv: parseRequiresEnv(fm),
  };
}

/**
 * Folded scalar (`description: >`): collect the indented continuation lines until
 * the next top-level key. Blank lines inside the block are kept (a paragraph break
 * collapses to a space) so nothing after a blank line is dropped.
 */
function foldedDescription(fm: string): string | undefined {
  const lines = fm.split("\n");
  const start = lines.findIndex((l) => /^description:[ \t]*>/.test(l));
  if (start < 0) return undefined;
  const collected: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^[ \t]+\S/.test(line) || line.trim() === "") {
      collected.push(line.trim());
    } else {
      break; // a non-indented, non-blank line is the next key
    }
  }
  const text = collected.filter(Boolean).join(" ");
  return text || undefined;
}

/**
 * Extract the list items under `requires_env:` only (not any other frontmatter list).
 * An explicit empty list (`requires_env: []`) yields `[]` — that's the no-key public
 * variant. Only a total *absence* of the key falls back to the camp default, so an
 * older skill without the field keeps working.
 */
function parseRequiresEnv(fm: string): string[] {
  if (/^[ \t]*requires_env:[ \t]*\[[ \t]*\][ \t]*$/m.test(fm)) return [];
  const block = fm.match(/^[ \t]*requires_env:[ \t]*\n((?:[ \t]*-[ \t]*\S.*\n?)+)/m);
  if (block) return [...block[1].matchAll(/^[ \t]*-[ \t]*([A-Za-z0-9_]+)/gm)].map((x) => x[1]);
  return ["PLAYAOS_API_KEY"];
}

/** Render the `requires_env` frontmatter block — inline `[]` when empty, else a YAML list. */
export function renderRequiresEnv(list: string[]): string {
  return list.length ? `requires_env:\n${list.map((e) => `  - ${e}`).join("\n")}` : "requires_env: []";
}

/** Write a per-harness skill: frontmatter + body, plus a clean copy of the skill's references/. */
export function writeSkill(outDir: string, frontmatter: string, body: string, skillName = "playaos"): void {
  if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "SKILL.md"), `${frontmatter}\n${body}`, "utf8");
  const refs = join(skillDir(skillName), "references");
  if (existsSync(refs)) cpSync(refs, join(outDir, "references"), { recursive: true });
}
