import type { Logger } from "@y-core/forge/logging";
import { createMailChannelsTransport } from "@y-core/forge/services/mail";
import type { MailTransport } from "@y-core/forge/services/mail";

import type { AppConfig } from "../../app/types";

const SENDER_NAME = "Forge Studio";

/** Builds the transport one message is mailed through, from the validated config and the request's logger. */
export type Mailer = (config: AppConfig, logger: Logger) => MailTransport;

/** The MailChannels transport over the `email` config, every message signed with this deployment's sender name. */
export const mailChannelsMailer: Mailer = (config, logger) => createMailChannelsTransport({ ...config.email, senderName: SENDER_NAME }, { logger });
