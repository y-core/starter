import { describe, expect, it } from "bun:test";

import { createController, createMiddleware, get, route } from "@y-core/forge/router";
import { createRateLimiter } from "@y-core/forge/security";

import { securityHeaders } from "../../../src/app/config";
import type { AppEnv } from "../../../src/app/types";
import { rateLimitPolicy } from "../../../src/rate-limit/app/middleware";
import { createWorker } from "../../../src/worker";
import { createAdmittingLimiter, createSpentLimiter } from "../../limiter";
import { quietChannels } from "../app";
import { createMinimumEnv } from "../bindings";

const probeRouteMap = route({ probe: get("/fixture/rate-limit") });

function createProbeApp() {
  const probed = createWorker(securityHeaders, createMinimumEnv(), quietChannels);
  probed.map(
    probeRouteMap,
    createController(probeRouteMap, {
      actions: { probe: { middleware: createMiddleware(createRateLimiter<AppEnv>(rateLimitPolicy)), handler: () => new Response("ok") } },
    }),
  );
  return probed;
}

const CALLER_IP = "203.0.113.1";

function limiterEnv(limiter?: unknown): AppEnv {
  const env: Record<string, unknown> = { ...createMinimumEnv() };
  if (limiter !== undefined) env.RATE_LIMITER = limiter;
  return env as unknown as AppEnv;
}

function probe(app: ReturnType<typeof createProbeApp>, env: AppEnv, headers: Record<string, string> = { "CF-Connecting-IP": CALLER_IP }) {
  return app.request(probeRouteMap.probe.href(), { headers }, env);
}

describe("the shared rate-limit policy on the production entry", () => {
  const app = createProbeApp();

  it("admits a request the limiter has budget for", async () => {
    const res = await probe(app, limiterEnv(createAdmittingLimiter()));

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("refuses a request the limiter has run out of budget for", async () => {
    const res = await probe(app, limiterEnv(await createSpentLimiter(CALLER_IP)));

    expect(res.status).toBe(429);
    expect(await res.text()).toBe("Too many requests. Please try again later.");
  });

  it("keys the limiter by CF-Connecting-IP alone", async () => {
    const limiter = createAdmittingLimiter();
    await probe(app, limiterEnv(limiter), { "CF-Connecting-IP": "5.6.7.8" });

    expect(limiter.keys).toEqual(["5.6.7.8"]);
  });

  it("answers 503 without asking the limiter when CF-Connecting-IP is absent", async () => {
    const limiter = createAdmittingLimiter();
    const res = await probe(app, limiterEnv(limiter), {});

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
    expect(limiter.keys).toEqual([]);
  });

  it("answers 503 when the RATE_LIMITER binding is absent", async () => {
    const res = await probe(app, limiterEnv());

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("Service Unavailable");
  });

  it("refuses to serve when the RATE_LIMITER binding is present but malformed", async () => {
    const res = await probe(app, limiterEnv({ check: async () => ({ success: true }) }));

    expect(res.status).toBe(500);
  });
});
