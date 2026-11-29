// `npm run dev`: generates the Panda styles, then starts Next on port 8002.
//
// A Windows terminal may report the drive letter in lowercase ("c:\..."), and
// Panda then silently drops most of panda.config.ts. Both steps are therefore
// started from the uppercase spelling of the project folder.
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());

function run(script, args) {
  const result = spawnSync(process.execPath, [join(cwd, "node_modules", script), ...args], {
    cwd,
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("@pandacss/dev/bin.js", ["codegen"]);
run("next/dist/bin/next", ["dev", "--turbopack", "-p", "8002"]);
