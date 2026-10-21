import { get, post, route } from "@y-core/forge/router";

export const uploadsRouteMap = route({ page: get("/uploads"), submit: post("/api/uploads"), file: get("/uploads/file") });
