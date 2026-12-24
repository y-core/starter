import { defineDetectorExcludes } from "@y-core/forge/warden";

export const detectorExcludes = defineDetectorExcludes({
  rules: {
    "workers-platform-no-hardcoded-secret": {
      globs: ["src/app/secrets.fixtures.ts"],
      reason: "Committed test values that no deployment holds; local and test runs fill their secrets from them.",
    },
  },
});
