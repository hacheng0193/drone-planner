# Planning and WPML export Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Execute inline on the requested feature branch.

**Goal:** Complete phases 3 and 4 of the original spec.
**Architecture:** Keep one Viewer and AppStore. Suspend explore input in planning; use the existing Viewer for the camera preview and a second Cesium Scene (shared loaded primitives) for the overhead view. Editing, route ordering, light classification and export are separate modules.
**Tech Stack:** TypeScript, Cesium, Vitest, browser print, fflate.
**Spec:** docs/superpowers/specs/2026-09-30-drone-planner-design.md

## Global Constraints
- Pure frontend; no cloud or new storage implementation.
- Existing Google source thumbnail restrictions continue to apply.
- Preserve WGS84 ellipsoidal heights; never treat AGL as height relative to takeoff.
- DJI Fly file replacement is experimental; preserve device metadata from a user-supplied KMZ rather than invent consumer-drone enum values.
- Keep Traditional Chinese and English UI.

## Review Focus
- Unknown terrain and changed coordinates invalidate AGL and thumbnails.
- Heading wraparound, night and overhead sun cannot mislabel lighting.
- Deleting the selected shot or returning to explore restores usable controls.
- KMZ input is size limited, validated and handled locally; malformed XML or multiple routes fail explicitly.
- Heights are relative to an explicitly confirmed takeoff ellipsoidal height; incompatible lenses/profile combinations block export.

### Task 1: Shot operations
- [x] Test nearest-neighbor order (stable first point), lighting, validated edits and persistence.
- [x] Implement src/engine/shot.ts and AppStore updateShot/reorderShots/rename.
- [x] Verify focused tests.

### Task 2: Planning mode
- [x] Test panel editing/selection/delete/reorder and mode isolation.
- [x] Implement planning panel and overhead Viewer using the same source factory (no reload of the preview scene), route/frustum/sun entities, active preview, add-current-shot and convert-favorites.
- [x] Integrate mode switch and responsive layout; preview edits with the selected shot's time/profile.
- [x] Verify tests and browser.

### Task 3: Export and teaching
- [x] Test XML/ZIP structure, coordinate order, altitude, actions, malformed/unsupported input and escaped printable HTML.
- [x] Implement KMZ template reader + waypoint replacement and standalone WPML download, matching wide-lens consumer missions only until lens metadata is verified.
- [x] Implement printable shot sheet and in-app Android/RC/iOS instructions with backup/restore and DJI documentation links.
- [x] Verify full tests, typecheck and build; review branch.

## Decisions
- Original spec is already supplied and user explicitly requests execution; proceed without another design approval cycle.
- Two viewers share project/state but load independent scene providers: Cesium primitives cannot have two owners. Keep the main viewer live for preview and restore explore layout/inputs on exit.
- No invented geoid correction: relative heights use WGS84 differences (geoid cancels at the same takeoff reference); display AGL as estimated surface clearance. No orthometric export.

## Verification and review record
- Independent review: initial capture data loss, narrow mobile layout, namespace mismatch and templateId association addressed.
- Browser: loaded Google(ion), captured shot, switched to planning, edited heading to 90°, observed updated camera preview and side-light label; screenshot /private/tmp/drone-plan-preview.png. Subsequent hot reloads caused CDP timeouts under resource contention.
- Automated: XML semantics tested in jsdom (happy-dom does not handle inherited XML namespaces correctly); ZIP round trip, native uav namespace/minimal template, metadata mismatch and namespace consistency covered.
- Ruling: consumer family68 is shared; template validation can reject enterprise/unknown families but cannot infer an exact Mini/Air/Mavic model. Require explicit same-device confirmation and document this limit.
- Ruling: lens mapping and real-device acceptance are unverified; block telephoto export and retain a usable shot sheet for every profile/lens.
- Concurrent work: fullscreen/navigation modifications appeared during execution in shared files; leave working tree changes uncommitted to avoid absorbing another task’s edits.
- Final verification: `npm test -- --maxWorkers=2` → 45 files / 194 tests passed; `npm run build` → typecheck and production build passed; `git diff --check` → clean. Vite reports the existing large Cesium bundle warning.
