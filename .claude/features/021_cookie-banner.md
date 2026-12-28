---
id: "021"
slug: cookie-banner
title: Shared CookieBanner and central legal addresses (SCOUT-960)
role: frontend
type: feature
extends: "019 is not affected; CookieConsent stays deprecated (see 0.16.0)"
---

# Shared CookieBanner and central legal addresses

## Description
Every ScoutTech app shows the same cookie banner, with the texts approved on 2026-12-28 (legal/drafts/cookies-v2.md, section Banner), and the library knows the address of the central legal texts. Card SCOUT-960, parent SCOUT-942.

## Requirements
- `CookieBanner` component: props `policyHref`, `saved`, `onSubmit`, `openInSettings`. First view with Aceptar, Rechazar (same size, variant and weight) and Configurar. Settings view with Necesarias (locked on) and Analíticas (off by default), Guardar and Volver. No marketing category. `onSubmit` gives `{ technical: true, analysis }`.
- Not full screen: fixed at the bottom, nothing optional loads before an answer; closing is not an answer. Focus moves in on mount and returns to the previous element on unmount.
- `consentCookie.ts`: `readCookieConsent`, `writeCookieConsent`, `buildCookieConsentHeader`. Cookie `cookie_consent`, 1 year, path /, SameSite Lax, Secure on https. Ignores an old `marketing` value and keeps the rest of the answer.
- `CookieConsent` marked `@deprecated`, kept until every app has changed.
- `SCOUTTECH_PATHS`: `legalNotice` `/legal/aviso-legal`, `minors` `/legal/menores`.
- Demo gallery example, CHANGELOG entry 0.16.0, package version 0.16.0.
- Release tag `v0.16.0` NOT created here: needs user confirmation.

## Touches existing endpoints
no

## Done when
- Vitest covers accept, reject, settings with analytics off by default, old cookie with marketing, broken cookie, reopen with saved choice, focus and keyboard.
- Typecheck, lint and build pass; `node .claude/scripts/verify.cjs` green with Sonar gate ScoutTech New Code.
