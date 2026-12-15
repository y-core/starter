/** The base32 authenticator secret every provisioned account's confirmed TOTP app holds: a test fixture, piped to `forge auth user add`. */
export const SEEDED_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

/** The provisioning URI an authenticator app enrolled with the seeded secret would read, at forge's SHA-1, six-digit, 30-second defaults. */
export const SEEDED_TOTP_URI = `otpauth://totp/seeded?secret=${SEEDED_TOTP_SECRET}&algorithm=SHA1&digits=6&period=30`;

/** Each provisioned account: an auth-forge administrator or not, and its role on starter's client. */
export const SEEDED_USERS = {
  admin: { email: "admin@example.com", admin: true, role: "admin" },
  member: { email: "member@example.com", admin: false, role: "member" },
  doomed: { email: "doomed@example.com", admin: false, role: "member" },
  // auth-forge mails one account at most five live codes, so the journeys after the role cases sign in with an account of their own.
  traveler: { email: "traveler@example.com", admin: false, role: "member" },
} as const;

export type SeededUser = keyof typeof SEEDED_USERS;
