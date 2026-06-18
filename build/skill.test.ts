import { describe, it, expect } from "vitest";
import { parseFrontmatter } from "./skill.js";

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

  it("throws on missing frontmatter", () => {
    expect(() => parseFrontmatter("no frontmatter here")).toThrow("frontmatter");
  });
});
