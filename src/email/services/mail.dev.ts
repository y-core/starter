import { createDevMailbox, createLoggingMailTransport } from "@y-core/forge/services/mail/dev";
import type { DevMailbox } from "@y-core/forge/services/mail/dev";

import type { Mailer } from "./mail";

/** The armed build's mailbox, which `devMailer` sends into and `GET /__dev/mail` reads. */
export const devMailbox: DevMailbox = createDevMailbox();

/** The armed build's mailer: each message written to the request's log and kept in `devMailbox`, none delivered. */
export const devMailer: Mailer = (config, logger) => devMailbox.transport(createLoggingMailTransport({ logger, from: config.email.from }));
