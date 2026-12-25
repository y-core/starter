import { createDevMailbox, createLoggingMailTransport } from "@y-core/forge/services/mail/dev";
import type { DevMailbox } from "@y-core/forge/services/mail/dev";

import type { Mailer } from "./mail";

export const devMailbox: DevMailbox = createDevMailbox();

export const devMailer: Mailer = (config, logger) => devMailbox.transport(createLoggingMailTransport({ logger, from: config.email.from }));
