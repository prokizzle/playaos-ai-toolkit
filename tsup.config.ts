import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  // Bundle @playaos/api-client into the single dist/index.js so the published CLI
  // keeps its zero-runtime-dependency guarantee (it is a devDependency, not a runtime dep).
  noExternal: [/@playaos\/api-client/],
  banner: {
    js: "#!/usr/bin/env node",
  },
});
