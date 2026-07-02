import { describe, it, expect } from "vitest";
import { parseFrontmatter, readSkill, renderRequiresEnv } from "./skill.js";

const fm = (inner: string, body = "\n# Body\n"): string => `---\n${inner}\n---\n${body}`;

describe("parseFrontmatter", () => {
  it("parses the canonical structure", () => {
    const { meta, body } = parseFrontmatter(
      fm(
        [
          "name: playaos",
          "description: >",
          "  Operate a camp via the API.",
          "license: MIT",
          "version: 0.1.0",
          "metadata:",
          "  category: productivity",
          "  requires_env:",
          "    - PLAYAOS_API_KEY",
        ].join("\n"),
      ),
    );
    expect(meta).toEqual({
      name: "playaos",
      description: "Operate a camp via the API.",
      version: "0.1.0",
      license: "MIT",
      category: "productivity",
      requiresEnv: ["PLAYAOS_API_KEY"],
    });
    expect(body).toContain("# Body");
  });

  it("normalises CRLF and a leading BOM", () => {
    const raw =
      "﻿---\r\nname: playaos\r\nmetadata:\r\n  category: ops\r\n  requires_env:\r\n    - K\r\n---\r\nbody\r\n";
    const { meta } = parseFrontmatter(raw);
    expect(meta.name).toBe("playaos");
    expect(meta.category).toBe("ops");
    expect(meta.requiresEnv).toEqual(["K"]);
  });

  it("does not let a stray 'category:' in the description pollute category", () => {
    const { meta } = parseFrontmatter(
      fm(
        [
          "name: playaos",
          "description: >",
          "  Use the category: field to filter things.",
          "metadata:",
          "  category: productivity",
          "  requires_env:",
          "    - PLAYAOS_API_KEY",
        ].join("\n"),
      ),
    );
    expect(meta.category).toBe("productivity");
    expect(meta.description).toContain("category: field");
  });

  it("scopes requires_env to its own list, ignoring other frontmatter lists", () => {
    const { meta } = parseFrontmatter(
      fm(
        [
          "name: playaos",
          "keywords:",
          "  - burning",
          "  - camp",
          "metadata:",
          "  category: productivity",
          "  requires_env:",
          "    - PLAYAOS_API_KEY",
        ].join("\n"),
      ),
    );
    expect(meta.requiresEnv).toEqual(["PLAYAOS_API_KEY"]);
  });

  it("keeps text after a blank line in a folded description", () => {
    const { meta } = parseFrontmatter(
      fm(
        [
          "name: playaos",
          "description: >",
          "  First paragraph.",
          "",
          "  Second paragraph.",
          "metadata:",
          "  category: productivity",
          "  requires_env:",
          "    - PLAYAOS_API_KEY",
        ].join("\n"),
      ),
    );
    expect(meta.description).toBe("First paragraph. Second paragraph.");
  });

  it("reads an explicit empty requires_env list (public variant)", () => {
    const { meta } = parseFrontmatter(
      fm(
        [
          "name: playaos-public",
          "metadata:",
          "  category: productivity",
          "  requires_env: []",
        ].join("\n"),
      ),
    );
    expect(meta.requiresEnv).toEqual([]);
  });

  it("defaults to PLAYAOS_API_KEY only when requires_env is absent entirely", () => {
    const { meta } = parseFrontmatter(
      fm(["name: playaos", "metadata:", "  category: productivity"].join("\n")),
    );
    expect(meta.requiresEnv).toEqual(["PLAYAOS_API_KEY"]);
  });

  it("names the offending skill in the malformed-frontmatter error", () => {
    expect(() => parseFrontmatter("no frontmatter here", "playaos-public")).toThrow(
      "skills/playaos-public/SKILL.md",
    );
  });

  it("throws on missing frontmatter", () => {
    expect(() => parseFrontmatter("no frontmatter here")).toThrow("frontmatter");
  });
});

describe("renderRequiresEnv", () => {
  it("renders a YAML list for a non-empty set", () => {
    expect(renderRequiresEnv(["A", "B"])).toBe("requires_env:\n  - A\n  - B");
  });

  it("renders an inline [] for an empty set", () => {
    expect(renderRequiresEnv([])).toBe("requires_env: []");
  });
});

describe("authored skills on disk", () => {
  it("the camp skill requires PLAYAOS_API_KEY", () => {
    expect(readSkill("playaos").meta.requiresEnv).toEqual(["PLAYAOS_API_KEY"]);
  });

  it("the public variant requires no env (requires_env: [])", () => {
    const { meta } = readSkill("playaos-public");
    expect(meta.name).toBe("playaos-public");
    expect(meta.requiresEnv).toEqual([]);
  });
});
