import "../showcase/client/scopes"; /* feature:showcase */
import "../contact/client/result"; /* feature:contact */
import "../uploads/client/result"; /* feature:uploads */
// Side-effect-imports `ui/core/client` since forge 0.0.73.
import "@y-core/forge/ui/chrome/client";
import "@y-core/forge/auth/client"; /* feature:auth */
import { resume } from "@y-core/forge/ui/client";
import "@y-core/forge/ui/client/htmx";

import { SERVICE_WORKER_PATH } from "../model/offline";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(SERVICE_WORKER_PATH).catch(() => undefined);
}

// The side-effect imports above register the `navbar` and `turnstile` scopes, so `resume()` is the
// whole of the mounting this app does.
resume();
