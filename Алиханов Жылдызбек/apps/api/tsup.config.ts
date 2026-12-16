import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/worker.ts", "src/db/seed.ts"],
  format: ["esm"],
  target: "node20",
  platform: "node",
  sourcemap: true,
  clean: true,
  // shared пакетти бандлга кошобуз (ал .ts түрүндө)
  noExternal: ["@ajybek/shared"],
});
