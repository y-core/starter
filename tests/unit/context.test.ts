import { describe, expect, it } from "bun:test";

import { buildRequest, createTestContext } from "@y-core/forge/testing";
import { createPrimaryNav } from "@y-core/forge/ui/chrome";

import { configStore } from "../../src/app/config";
import { renderContext } from "../../src/app/context";
import type { AppEnv, AppNavContribution, AppPrimaryNav } from "../../src/app/types";
import { CONFIG_ENV, createTestEnv } from "../env";

const SITE_ORIGIN = "https://example.com";

const configEnv = createTestEnv({ SITE_ORIGIN, ...CONFIG_ENV });

function context() {
  return createTestContext<AppEnv>(buildRequest("/", { baseUrl: SITE_ORIGIN }), { env: configEnv });
}

describe("renderContext — the navbar state", () => {
  it("shows no filter and no slot when no contribution states a resolver", async () => {
    const nav: AppPrimaryNav = createPrimaryNav([{ items: [{ label: "Alpha", href: "alpha" }], hrefs: { alpha: "/alpha" } }]);

    const rendered = await renderContext(context(), configStore.get(configEnv), nav);

    expect(rendered).toEqual({ nav: { activeFilters: [], slots: {} }, baseUrl: SITE_ORIGIN, nonce: "" });
  });

  it("merges every resolver's filters and slots in contribution order", async () => {
    const contributions: AppNavContribution<string>[] = [
      {
        items: [{ label: "Alpha", href: "alpha" }],
        hrefs: { alpha: "/alpha" },
        state: () => Promise.resolve({ activeFilters: ["anonymous"], slots: { alphaSlot: "alpha" } }),
      },
      {
        items: [{ label: "Beta", href: "beta" }],
        hrefs: { beta: "/beta" },
        state: () => Promise.resolve({ activeFilters: ["member", "admin"], slots: { betaSlot: "beta" } }),
      },
    ];
    const nav: AppPrimaryNav = createPrimaryNav(contributions);

    const rendered = await renderContext(context(), configStore.get(configEnv), nav);

    expect(rendered.nav).toEqual({ activeFilters: ["anonymous", "member", "admin"], slots: { alphaSlot: "alpha", betaSlot: "beta" } });
  });

  it("runs each resolver against the request it renders", async () => {
    const resolve: AppNavContribution<string>["state"] = (c) => Promise.resolve({ activeFilters: [c.url.pathname], slots: {} });
    const nav: AppPrimaryNav = createPrimaryNav([{ items: [], hrefs: {}, state: resolve }]);

    const rendered = await renderContext(context(), configStore.get(configEnv), nav);

    expect(rendered.nav.activeFilters).toEqual(["/"]);
  });
});
