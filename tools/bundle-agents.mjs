// Bundle the agent service into one file, so Vercel needs no monorepo install.
// Usage: node tools/bundle-agents.mjs   then deploy agents/dist with the Vercel CLI.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// esbuild comes with tsx, which the agents package already depends on.
const fromAgents = createRequire(resolve("agents/package.json"));
const esbuild = createRequire(fromAgents.resolve("tsx/package.json"))("esbuild");

mkdirSync("agents/dist/api", { recursive: true });
await esbuild.build({
  entryPoints: ["agents/src/vercel.ts"],
  outfile: "agents/dist/api/index.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  // Some dependencies are CommonJS and call require() at run time.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "warning",
});

writeFileSync("agents/dist/package.json", JSON.stringify({ name: "earnmark-agents", private: true, type: "module" }, null, 2));
writeFileSync(
  "agents/dist/vercel.json",
  JSON.stringify(
    {
      framework: null,
      buildCommand: "",
      outputDirectory: ".",
      functions: { "api/index.mjs": { maxDuration: 120 } },
      rewrites: [{ source: "/(.*)", destination: "/api/index" }],
    },
    null,
    2,
  ),
);
console.log("agents/dist ready");
