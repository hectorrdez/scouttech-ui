/** Name of the cookie that stores the user's cookie choice (same in every ScoutTech app). */
export const COOKIE_CONSENT_NAME = "cookie_consent";

/** One year, in seconds. */
export const COOKIE_CONSENT_MAX_AGE = 60 * 60 * 24 * 365;

/** What the banner reports on submit. There is no marketing category. */
export type CookieConsentChoice = {
  technical: true;
  analysis: boolean;
};

/** Stored shape. `marketing` from old cookies is dropped on read and never written. */
export type StoredCookieConsent = CookieConsentChoice & {
  answered: boolean;
};

/**
 * Reads the stored choice from a cookie header string (`document.cookie` by default).
 * Returns null when the cookie is missing or broken. An old value with `marketing` is
 * accepted: the marketing key is ignored and the rest of the answer is kept, so nobody is asked twice.
 */
export function readCookieConsent(
  cookieHeader: string = typeof document === "undefined" ? "" : document.cookie,
): StoredCookieConsent | null {
  const entry = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_CONSENT_NAME}=`));
  if (!entry) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(entry.slice(COOKIE_CONSENT_NAME.length + 1)));
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.answered !== "boolean") return null;
    return {
      technical: true,
      analysis: record.analysis === true,
      answered: record.answered,
    };
  } catch {
    return null;
  }
}

/** Builds the Set-Cookie string for a choice. Secure is added on https. */
export function buildCookieConsentHeader(
  choice: CookieConsentChoice,
  options: { secure?: boolean } = {},
): string {
  const value: StoredCookieConsent = { technical: true, analysis: choice.analysis, answered: true };
  const parts = [
    `${COOKIE_CONSENT_NAME}=${encodeURIComponent(JSON.stringify(value))}`,
    "path=/",
    `max-age=${COOKIE_CONSENT_MAX_AGE}`,
    "SameSite=Lax",
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * Saves the choice in the `cookie_consent` cookie (1 year, path /, SameSite Lax, Secure on https).
 * Returns the header string it wrote. Without a document (SSR) it only builds the string.
 */
export function writeCookieConsent(
  choice: CookieConsentChoice,
  options: { secure?: boolean } = {},
): string {
  const secure =
    options.secure ?? (typeof location !== "undefined" && location.protocol === "https:");
  const header = buildCookieConsentHeader(choice, { secure });
  if (typeof document !== "undefined") document.cookie = header;
  return header;
}
