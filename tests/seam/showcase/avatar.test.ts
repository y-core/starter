import { describe, expect, it } from "bun:test";

import { readAttribute } from "@y-core/forge/testing";

import { app } from "../app";
import { createMinimumEnv } from "../bindings";

const MINIMUM_ENV = createMinimumEnv();

describe("avatar endpoint", () => {
  it("serves the portrait as SVG from this app, so the catalog never fetches a remote image", async () => {
    const res = await app.request("/showcase/ui/api/avatar", {}, MINIMUM_ENV);
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(body.startsWith("<svg ")).toBe(true);
    expect(readAttribute(body, "aria-label")).toBe("Portrait");
  });

  it("sets no cache header, neither from the controller nor from this app's middleware", async () => {
    const res = await app.request("/showcase/ui/api/avatar", {}, MINIMUM_ENV);

    expect(res.headers.get("cache-control")).toBe(null);
  });
});
