// Bundles each *.test.ts (workspace packages inline, third-party deps external),
// then runs them with Node's test runner against a throwaway SQLite database.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(root, "..");
const outDir = path.join(pkgDir, ".test-build");
const dataDir = path.join(pkgDir, ".test-data");
const deps = new Set();
// Only this package's own dependencies stay external; the db package's extras are bundled.
for (const p of [path.join(pkgDir, "package.json")]) {
  const j = JSON.parse(readFileSync(p, "utf8"));
  for (const n of Object.keys({ ...j.dependencies, ...j.devDependencies })) if (!n.startsWith("@workspace/")) deps.add(n);
}
const external = [...deps].flatMap(n => [n, `${n}/*`]).concat(["@libsql/*", "libsql"]);

rmSync(outDir, { recursive: true, force: true });
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });
const tests = readdirSync(path.join(pkgDir, "src/lib")).filter(f => f.endsWith(".test.ts"));
await build({
  entryPoints: tests.map(f => path.join(pkgDir, "src/lib", f)),
  outdir: outDir, outExtension: { ".js": ".mjs" },
  bundle: true, platform: "node", format: "esm", external, logLevel: "error",
  banner: { js: "import { createRequire as __cr } from 'node:module'; globalThis.require = __cr(import.meta.url);" },
});
// One file at a time: the test files share one SQLite database, and parallel migrations can collide.
const result = spawnSync(process.execPath, ["--test", "--test-concurrency=1", ...tests.map(f => path.join(outDir, f.replace(/\.ts$/, ".mjs")))], {
  stdio: "inherit", cwd: pkgDir,
  env: {
    ...process.env,
    HOMEWORK_AI_ENABLED: "false", AGENT_KEY: "", OPENAI_API_KEY: "",
    DATABASE_URL: `file:${path.join(dataDir, "test.db")}`,
    MIGRATIONS_DIR: path.resolve(pkgDir, "../../lib/db/drizzle"),
    SESSION_SECRET: "test-secret",
    GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret",
    GOOGLE_REDIRECT_URI: "https://dashboard.example.test/api/integrations/google/callback",
  },
});
rmSync(outDir, { recursive: true, force: true });
rmSync(dataDir, { recursive: true, force: true });
process.exit(result.status ?? 1);
