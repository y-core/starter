import "../showcase/client/scopes"; /* feature:showcase */
import "../contact/client/result"; /* feature:contact */
import "@y-core/forge/ui/chrome/client";
import "@y-core/forge/auth/client"; /* feature:auth */
import { resume } from "@y-core/forge/ui/client";
import "@y-core/forge/ui/client/htmx";

import { SERVICE_WORKER_PATH } from "../model/offline";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(SERVICE_WORKER_PATH).catch(() => undefined);
}

resume();
