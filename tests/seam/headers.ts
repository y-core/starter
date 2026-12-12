import { FORM_ACTION_ORIGINS, WIDGET_ORIGINS } from "../env";

/** The CSP header with its per-request nonce replaced by `'nonce-N'`, so the rest compares exactly. */
export function normalizedCsp(res: Response): string | null {
  return res.headers.get("content-security-policy")?.replace(/'nonce-[^']+'/g, "'nonce-N'") ?? null;
}

/** The one nonce source a CSP header carries, or `null` when it carries none or several. */
export function cspNonce(res: Response): string | null {
  const nonces = [...(res.headers.get("content-security-policy") ?? "").matchAll(/'nonce-([^']+)'/g)];
  return nonces.length === 1 ? (nonces[0]?.[1] ?? null) : null;
}

/** The production policy every response carries, nonce normalized: forge's defaults, with script, connect and frame sources widened to the kept widgets and form actions to the kept form targets. */
export const PRODUCTION_CSP = [
  "default-src 'self'",
  ["script-src 'self' 'nonce-N'", ...WIDGET_ORIGINS].join(" "),
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  ["connect-src 'self'", ...WIDGET_ORIGINS].join(" "),
  ["form-action 'self'", ...FORM_ACTION_ORIGINS].join(" "),
  "frame-ancestors 'none'",
  ["frame-src 'self'", ...WIDGET_ORIGINS].join(" "),
  "object-src 'none'",
  "base-uri 'self'",
  "upgrade-insecure-requests",
].join("; ");
