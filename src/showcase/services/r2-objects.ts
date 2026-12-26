import type { AppContext } from "@y-core/forge/context";
import type { KeyRing } from "@y-core/forge/crypto/keyring";
import { ok } from "@y-core/forge/result";
import type { Result } from "@y-core/forge/result";
import { createObjectStore, createSignedObjectUrl, createR2Backend } from "@y-core/forge/storage/r2";
import type { ObjectStore } from "@y-core/forge/storage/r2";

import type { AppEnv } from "../../app/types";
import type { R2ObjectReading } from "../model/types";

const OBJECT_KEY = "r2-object.txt";
const LINK_SECONDS = 15 * 60;

function showcaseStore(c: AppContext<AppEnv>): ObjectStore {
  // warden-allow apps-code-review-raw-env — an R2 bucket binding, not a secret or a scalar setting
  return createObjectStore(createR2Backend(c.env.SHOWCASE_BUCKET), { prefix: "showcase" });
}

export async function writeShowcaseObject(c: AppContext<AppEnv>, { now }: { now: () => number }): Promise<Result<void>> {
  const body = `Written by the forge showcase at ${new Date(now()).toISOString()}.\n`;
  const stored = await showcaseStore(c).put(OBJECT_KEY, body, { contentType: "text/plain; charset=utf-8" });
  return stored.ok ? ok(undefined) : stored;
}

export async function readObjectWithLink(
  c: AppContext<AppEnv>,
  { ring, linkBase }: { ring: KeyRing; linkBase: string },
): Promise<Result<R2ObjectReading>> {
  const found = await showcaseStore(c).head(OBJECT_KEY);
  if (!found.ok) return found;
  if (found.data === null) return ok({ stored: false });
  const link = await createSignedObjectUrl(ring, linkBase, OBJECT_KEY, { expiresInSeconds: LINK_SECONDS });
  const expiresAt = Number(new URL(link).searchParams.get("exp")) * 1000;
  return ok({ stored: true, key: found.data.key, size: found.data.size, link, expiresAt });
}

export function serveStoredObject(c: AppContext<AppEnv>, key: string): Promise<Result<Response>> {
  return showcaseStore(c).serveObject(c.request, key, { contentDisposition: "attachment" });
}
