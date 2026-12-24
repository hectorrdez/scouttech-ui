---
id: "027"
slug: guided-tour
title: Shared guided tour on driver.js (SCOUT-761)
role: frontend
type: feature
extends: null
---

# Shared guided tour on driver.js

## Description
Adds a shared guided tour helper to the library so each product can show a short onboarding tour over its real screen (SCOUT-761, parent SCOUT-636). The library owns the driver.js wiring, the ScoutTech theme and the keyboard and focus behaviour. It stores nothing: the product decides when a tour counts as seen.

## Requirements
- Add `driver.js` pinned exact (1.14.0). It is MIT licensed, has no React dependency, so it works with React 19 and Vite.
- `startGuidedTour({ key, version, steps, labels?, onFinished?, onSkipped? })` in `src/guided-tour.ts`. Steps are `{ target, title, body, route? }`; `target` is the value of a `data-tour` attribute on the page. Never a CSS class.
- Steps whose target is missing are left out. Steps with a `route` are kept only when `location.pathname` equals it; the helper never navigates.
- With no valid step, the tour does not start: the result says `{ started: false, reason: "no-target" }`. A tour does not start over an open `role="dialog"` with `aria-modal="true"`, or while another tour runs (`reason: "blocked"`).
- driver.js is loaded only when a tour starts: the engine lives in `src/guided-tour-engine.ts` and is reached through a dynamic import. The root barrel must not load driver.js.
- Next, back, skip (button) and Escape work. Escape and the close button count as skipped. Finishing the last step counts as finished. Callbacks receive `{ key, version }`.
- Focus returns to the element that was focused before the tour when it ends.
- Theme: popover, buttons and highlight use the ScoutTech colour tokens (`--color-ui-*`), so light and dark themes both apply.
- Reduced motion (`prefers-reduced-motion: reduce`) disables animation and smooth scrolling.
- Default labels are Spanish (Siguiente, Atrás, Omitir, Finalizar, "{{current}} de {{total}}"); products may override them.
- Export from the root barrel (`startGuidedTour` and types).
- Add a demo section to `demo/App.tsx` with a start button, data-tour targets and a route-free tour.
- Vitest covers next, back, skip, Escape, focus return, missing targets, blocked start, lazy loading and reduced motion, with driver.js mocked.
- Release: version 0.12.0 in `package.json`, CHANGELOG entry. The tag is prepared locally, not pushed.

## Touches existing endpoints
no

## Done when
- `node .claude/scripts/test.cjs` is green (exit 0).
- Tests cover the behaviour listed above.
- Sonar `ScoutTech New Code` gate passes (0 new issues, coverage >= 80%, duplication <= 3%, ratings A).
