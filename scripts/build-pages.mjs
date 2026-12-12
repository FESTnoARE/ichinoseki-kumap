import { spawnSync } from "node:child_process";
import { rename } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const apiDirectory = resolve(root, "src/app/api");
const parkedDirectory = resolve(root, ".pages-api-disabled");
let parked = false;

try {
  await rename(apiDirectory, parkedDirectory);
  parked = true;

  const nextCli = resolve(root, "node_modules/next/dist/bin/next");
  const result = spawnSync(process.execPath, [nextCli, "build"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      GITHUB_PAGES: "true",
      NEXT_PUBLIC_STATIC_SITE: "true",
    },
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
  if (parked) {
    await rename(parkedDirectory, apiDirectory);
  }
}
