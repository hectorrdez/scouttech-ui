import { afterEach, describe, expect, it } from "vitest";
import {
  buildCookieConsentHeader,
  readCookieConsent,
  writeCookieConsent,
} from "./consentCookie.js";

const encoded = (value: unknown) => encodeURIComponent(JSON.stringify(value));

describe("readCookieConsent", () => {
  it("returns null when there is no cookie", () => {
    expect(readCookieConsent("sid=abc; rid=def")).toBeNull();
  });

  it("returns null for a broken cookie", () => {
    expect(readCookieConsent("cookie_consent=%7Bnot-json")).toBeNull();
    expect(readCookieConsent(`cookie_consent=${encoded({ analysis: true })}`)).toBeNull();
  });

  it("reads an answered choice", () => {
    const header = `sid=x; cookie_consent=${encoded({ analysis: true, technical: true, answered: true })}`;
    expect(readCookieConsent(header)).toEqual({ technical: true, analysis: true, answered: true });
  });

  it("ignores an old marketing value and keeps the rest of the answer", () => {
    const header = `cookie_consent=${encoded({ marketing: true, analysis: true, technical: true, answered: true })}`;
    const read = readCookieConsent(header);
    expect(read).toEqual({ technical: true, analysis: true, answered: true });
    expect(read).not.toHaveProperty("marketing");
  });

  it("treats a missing analysis value as off", () => {
    const header = `cookie_consent=${encoded({ answered: true, marketing: true })}`;
    expect(readCookieConsent(header)?.analysis).toBe(false);
  });
});

describe("buildCookieConsentHeader", () => {
  it("writes the same name, path, one year, SameSite Lax and no Secure on http", () => {
    const header = buildCookieConsentHeader({ technical: true, analysis: false });
    expect(header.startsWith("cookie_consent=")).toBe(true);
    expect(header).toContain("path=/");
    expect(header).toContain("max-age=31536000");
    expect(header).toContain("SameSite=Lax");
    expect(header).not.toContain("Secure");
  });

  it("adds Secure on https", () => {
    expect(buildCookieConsentHeader({ technical: true, analysis: true }, { secure: true })).toContain("; Secure");
  });

  it("never writes a marketing value", () => {
    const header = buildCookieConsentHeader({ technical: true, analysis: true });
    expect(decodeURIComponent(header)).not.toContain("marketing");
  });
});

describe("writeCookieConsent", () => {
  afterEach(() => {
    document.cookie = "cookie_consent=; path=/; max-age=0";
  });

  it("stores the choice in document.cookie and reads it back", () => {
    writeCookieConsent({ technical: true, analysis: true }, { secure: false });
    expect(readCookieConsent()).toEqual({ technical: true, analysis: true, answered: true });
  });
});
