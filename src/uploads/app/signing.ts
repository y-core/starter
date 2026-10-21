import { createKeyRingResolver, importKeyRing, parseKeyRingSecrets } from "@y-core/forge/crypto/keyring";

import { configStore } from "../../app/config";
import type { AppEnv } from "../../app/types";

/** The key ring every upload link is signed and verified with. */
export const resolveUploadRing = createKeyRingResolver<AppEnv>((c) =>
  importKeyRing(parseKeyRingSecrets(configStore.get(c.env).uploads.signedUrlKeyRing)),
);
