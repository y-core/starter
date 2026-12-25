import { createEnvRef, createRequiredGroup } from "@y-core/forge/config";
import { createMailChannelsConfigSchema } from "@y-core/forge/services/mail";
import { v } from "@y-core/forge/validation";

import { secret } from "../../app/secrets";

const apiKey = secret("EMAIL_API_KEY");
const devMailboxToken = secret("DEV_MAILBOX_TOKEN");

export const EmailConfigEntries = {
  email: v.intersect([createMailChannelsConfigSchema({ apiKey: apiKey.schema }), createRequiredGroup({ to: v.pipe(v.string(), v.email()) })]),
  devMailbox: v.object({ token: devMailboxToken.schema }),
};

export const emailConfig = {
  email: { apiKey, from: createEnvRef("EMAIL_FROM"), to: createEnvRef("EMAIL_TO") },
  devMailbox: { token: devMailboxToken },
};
