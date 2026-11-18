// Module stubs rather than @types/node, so "types": [] keeps node globals out of the Worker program.
// Read by tests/seam/auth/sqlite-d1.ts, and by tests/workerd/ through @y-core/forge/testing/harness.

declare module "node:path" {
  export function resolve(...paths: string[]): string;
  export function dirname(path: string): string;
  export function join(...paths: string[]): string;
  export function basename(path: string, ext?: string): string;
  export function extname(path: string): string;
  export function relative(from: string, to: string): string;
  export function isAbsolute(path: string): boolean;
}

declare module "node:process" {
  const process: { env: Record<string, string | undefined> };
  export default process;
}

declare module "node:fs" {
  export function readFileSync(path: string | URL, encoding: "utf-8"): string;
  export function readdirSync(path: string | URL): string[];
  export function writeFileSync(path: string, data: string): void;
  export function rmSync(path: string, options?: { force?: boolean; recursive?: boolean }): void;
}
