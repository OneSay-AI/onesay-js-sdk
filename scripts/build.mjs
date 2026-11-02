// Builds dist from src, and copies LiveKit's own E2EE worker beside the RTC adapter, unchanged.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

rmSync("dist", { recursive: true, force: true });
const require = createRequire(join(process.cwd(), "package.json"));
const tsc = join(dirname(require.resolve("typescript/package.json")), "bin/tsc");
const built = spawnSync(process.execPath, [tsc, "-p", "tsconfig.json", "--noEmit", "false", "--allowImportingTsExtensions", "false", "--rootDir", "src", "--outDir", "dist", "--declaration"], { stdio: "inherit" });
if (built.status !== 0) process.exit(built.status ?? 1);
const livekit = join(process.cwd(), "node_modules/livekit-client");
const { exports: packageExports } = JSON.parse(readFileSync(join(livekit, "package.json"), "utf8"));
mkdirSync("dist/rtc", { recursive: true });
copyFileSync(join(livekit, packageExports["./e2ee-worker"].import), "dist/rtc/livekit-e2ee-worker.mjs");
copyFileSync(join(livekit, "LICENSE"), "dist/rtc/livekit-e2ee-worker.LICENSE");
