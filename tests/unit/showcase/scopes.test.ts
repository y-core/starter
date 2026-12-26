import { describe, expect, it } from "bun:test";

import { resumeScope } from "@y-core/forge/ui/client";
import { islandStateKey } from "@y-core/forge/ui/contracts";

import { SHOW_SCOPES } from "../../../src/showcase/model/scope-contract";
import "../../../src/showcase/client/scopes";

function createFakeScopeRoot(state: string): HTMLElement {
  return {
    dataset: { scope: SHOW_SCOPES.filter, [islandStateKey]: state },
    // warden-allow forge-consumption-upgrade-cast — a DOM stub holding only what a scope's setup reads
    querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
    querySelector: () => null,
    // warden-allow forge-consumption-upgrade-cast — a DOM stub holding only what a scope's setup reads
  } as unknown as HTMLElement;
}

function createFakeStatelessRoot(scope: string): HTMLElement {
  return {
    dataset: { scope },
    // warden-allow forge-consumption-upgrade-cast — a DOM stub holding only what a scope's setup reads
    querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
    querySelector: () => null,
    // warden-allow forge-consumption-upgrade-cast — a DOM stub holding only what a scope's setup reads
  } as unknown as HTMLElement;
}

describe("showcase client scope registration", () => {
  it("registers the 'show-filter' scope so it can be resumed", () => {
    const state = resumeScope(createFakeScopeRoot('{"query":""}'));
    expect(state).toBeDefined();
    expect(state?.query).toBeDefined();
  });

  for (const scope of ["show-roving-focus", "show-nav-drawer", "show-after-transitions"]) {
    it(`registers the '${scope}' scope so it resumes, and its setup tolerates a root without its anchor`, () => {
      expect(resumeScope(createFakeStatelessRoot(scope))).toBeDefined();
    });
  }

  it("returns undefined for an unregistered scope name", () => {
    expect(resumeScope(createFakeStatelessRoot("not-registered"))).toBeUndefined();
  });
});
