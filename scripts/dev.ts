import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs"; // feature:auth
import { dirname, join } from "node:path"; // feature:auth
import process from "node:process";

import { buildDevProfile } from "@y-core/forge/tooling/cf"; // feature:auth
import { CliError } from "@y-core/forge/tooling/cli"; // feature:auth

import { AUTH_FORGE_DIR, hasAuthForge } from "../config/auth-forge"; // feature:auth

// Wrangler already writes all it prints to a per-run file; a directory here keeps its naming and old-file cleanup, and no tee costs it the TTY.
const STARTER_LOG_DIR = ".wrangler/logs";
const stops: (() => void)[] = [];
let stopping = false;

function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const kill of stops) kill();
  process.exitCode = code;
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => stop(0));

function track(child: ChildProcess, kill: () => void): void {
  stops.push(() => {
    if (child.exitCode === null && child.signalCode === null) kill();
  });
  child.on("close", (code) => stop(code ?? 1));
}

// feature:auth:begin
class LaunchError extends Error {}

// One port in every checkout: the devbox proxy serves it as `starter-8786.devbox.test` once the workspace exposes it.
const AUTH_FORGE_PORT = 8786;
// auth-forge's output also goes here, truncated each run: starter's wrangler can redraw over it in the shared terminal.
const AUTH_FORGE_LOG = ".wrangler/auth-forge.log";
const HEALTH_TIMEOUT_MS = 120_000;
const HEALTH_INTERVAL_MS = 500;

// The issuer and address starter's `forge cf dev` serves, which auth-forge must match; a refusal is `forge cf dev`'s own.
async function readAuthForgeLaunch(): Promise<{ issuer: string; ip: string }> {
  const { vars, ip } = await buildDevProfile();
  const issuer = vars["AUTH_ISSUER"];
  if (typeof issuer !== "string") throw new LaunchError("dev: the dev profile serves no string AUTH_ISSUER");
  return { issuer, ip };
}

async function healthy(ip: string): Promise<boolean> {
  // The any-address listens on loopback too; a specific address answers only there, as forge's own profile resolves it.
  const host = ip === "0.0.0.0" ? "127.0.0.1" : ip;
  try {
    // `forge cf dev` serves a self-signed certificate.
    const answer = await fetch(`https://${host.includes(":") ? `[${host}]` : host}:${AUTH_FORGE_PORT}/api/health`, {
      tls: { rejectUnauthorized: false },
    } as RequestInit);
    return answer.ok;
  } catch {
    return false;
  }
}

async function startAuthForge(): Promise<boolean> {
  if (!hasAuthForge()) {
    console.error(`dev: auth-forge not found at ${AUTH_FORGE_DIR}: set AUTH_FORGE_DIR to its checkout`);
    return false;
  }
  let launch: { issuer: string; ip: string };
  try {
    // auth-forge listens where starter does: loopback, forge's default, unless the developer's `dev.ip` opens it to the proxy.
    launch = await readAuthForgeLaunch();
  } catch (error) {
    if (!(error instanceof CliError || error instanceof LaunchError)) throw error;
    console.error(error.message);
    return false;
  }
  const { issuer, ip } = launch;
  const args = ["run", "dev", "--", "--ip", ip, "--port", String(AUTH_FORGE_PORT), "--origin", issuer];
  // Its own process group and no stdin: the terminal's keys and Ctrl-C belong to starter's wrangler, and this
  // script stops auth-forge's whole group, the wrangler under `bun run` included.
  const child = spawn("bun", args, { cwd: AUTH_FORGE_DIR, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const logPath = join(process.cwd(), AUTH_FORGE_LOG);
  mkdirSync(dirname(logPath), { recursive: true });
  const log = openSync(logPath, "w");
  for (const [source, sink] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ] as const) {
    const decoder = new TextDecoder();
    source?.on("data", (chunk) => {
      const text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
      sink.write(text);
      writeSync(log, text);
    });
  }
  child.on("close", () => closeSync(log));
  console.log(`dev: auth-forge's output is also in ${AUTH_FORGE_LOG}`);
  track(child, () => child.pid !== undefined && process.kill(-child.pid, "SIGTERM"));
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  while (!stopping && Date.now() < deadline) {
    if (await healthy(ip)) return true;
    await new Promise((resolve) => setTimeout(resolve, HEALTH_INTERVAL_MS));
  }
  if (!stopping) console.error(`dev: auth-forge did not answer /api/health on port ${AUTH_FORGE_PORT} within ${HEALTH_TIMEOUT_MS / 1000}s`);
  return false;
}

if (!(await startAuthForge())) stop(1);
// feature:auth:end

if (!stopping) {
  const built = spawnSync("bun", ["run", "build:assets"], { stdio: "inherit" });
  if (built.status !== 0) stop(built.status ?? 1);
}
if (!stopping) {
  // Flags after `bun run dev --`, such as `--origin`, are starter's own.
  const app = spawn("forge", ["cf", "dev", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: { ...process.env, WRANGLER_LOG_PATH: STARTER_LOG_DIR },
  });
  console.log(`dev: starter's output is also in ${STARTER_LOG_DIR}/, one file per run`);
  track(app, () => app.kill("SIGTERM"));
}
