/** The cron table, loaded by `verify:cron`: Firefox and WebKit, which no tier of `config/steps.ts` runs. */

import { crossEngineStep, type Step } from "@y-core/forge/tooling/gate";

export default [crossEngineStep()] satisfies readonly Step[];
