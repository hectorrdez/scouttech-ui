---
id: "028"
slug: app-header
title: Shared signed-in app header (SCOUT-1015)
role: frontend
type: feature
extends: null
---

# Shared signed-in app header

## Description
Adds `AppHeader`, the signed-in bar shared by every ScoutTech product (SCOUT-1015, parent SCOUT-1014): same height, brand block and account menu everywhere, with slots the product fills. This feature covers the library only; adoption is SCOUT-1016 to SCOUT-1021.

## Requirements
- `src/AppHeader.tsx`, exported from the root barrel and as `scouttech-ui/AppHeader`. Props are those of the SCOUT-1015 card: product, brandHref, tagline, menu or nav (never both), context, search, primaryAction, actions, notifications, account, themeToggle, sticky, labels, className.
- 64 px high at every width. Name and tagline always visible, never truncated. The tagline defaults to "by ScoutTech" for every product, ScoutTech included (user decision 2026-12-30); `null` hides it.
- Account menu is a disclosure panel; "Cerrar sesión" is always last. Escape, outside click, route change and item selection close it. One layer open at a time.
- Below `md` the theme toggle moves to the account panel and search opens as a row under the bar. From `xl` the nav items and the account name are in the bar.
- Demo: one example per product, plus `?appheader=<brand>&theme=light|dark` to see one bar at full page width.
- Release: version 0.17.0 and CHANGELOG entry. Merge to main and the tag need the user's OK.
- No change to PublicHeader, DropdownFloating or Aside. No new dependency.

## Touches existing endpoints
no

## Done when
- No clipping, overlap or wrapping from 360 px up in the six demo examples (`e2e/app-header.spec.ts`).
- Unit tests cover brand, slots, item kinds, sign out and the opening and closing rules.
- `node .claude/scripts/verify.cjs` is green, including Sonar `ScoutTech New Code`.
