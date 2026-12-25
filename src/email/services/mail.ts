import type { Logger } from "@y-core/forge/logging";
import { createMailChannelsTransport } from "@y-core/forge/services/mail";
import type { MailTransport } from "@y-core/forge/services/mail";

import type { AppConfig } from "../../app/types";

const SENDER_NAME = "Forge Studio";

export type Mailer = (config: AppConfig, logger: Logger) => MailTransport;

export const mailChannelsMailer: Mailer = (config, logger) => createMailChannelsTransport({ ...config.email, senderName: SENDER_NAME }, { logger });
