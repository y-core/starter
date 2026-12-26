/** A base32 test fixture, piped to `forge auth user add`. */
// warden-allow workers-platform-no-hardcoded-secret — a fixed secret for accounts seeded only on a local test server
export const SEEDED_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

/** At forge's SHA-1, six-digit, 30-second defaults. */
export const seededTotpUri = `otpauth://totp/seeded?secret=${SEEDED_TOTP_SECRET}&algorithm=SHA1&digits=6&period=30`;

export const SEEDED_USERS = {
  admin: { email: "admin@example.com", admin: true, role: "admin" },
  member: { email: "member@example.com", admin: false, role: "member" },
  doomed: { email: "doomed@example.com", admin: false, role: "member" },
  // auth-forge mails one account at most five live codes, so the journeys after the role cases sign in with an account of their own.
  traveler: { email: "traveler@example.com", admin: false, role: "member" },
} as const;

export type SeededUser = keyof typeof SEEDED_USERS;
