// Signing in with a user name. Firebase only knows e-mail addresses, so PGB Light keeps a small
// directory: the document is found through the SHA-256 of organisation and name and cannot be listed.
/** Plain form of a user name, or "" when it cannot be one. */
export function cleanLoginName(value) {
  const name = String(value ?? "").normalize("NFC").trim().toLowerCase();
  return /^[\p{L}\p{N}](?:[\p{L}\p{N}._-]{1,28})[\p{L}\p{N}]$/u.test(name) ? name : "";
}
export const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
/** Texts whose SHA-256 names the entry of a user name and of an account. */
export const nameEntry = (organization, name) => `pgb-light-name\n${organization}\n${name}`;
export const accountEntry = (organization, uid) => `pgb-light-account\n${organization}\n${uid}`;
