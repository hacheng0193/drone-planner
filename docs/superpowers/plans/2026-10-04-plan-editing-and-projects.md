# Altitude, map editing and projects Implementation Plan

> Execute inline with superpowers:executing-plans and test-driven-development; review with a fresh reviewer before completion.

**Goal:** Implement user-approved feature suggestions 1, 3 and 5 after committing the existing work.
**Spec:** Original design plus the user's explicit request on 2026-10-04.
**Architecture:** Extend schemaVersion1 with optional takeoff and target fields (old documents remain readable). Add pure altitude/aiming functions, project transitions through AppStore/ProjectStore, and Cesium map gestures with guarded asynchronous surface sampling.

## Constraints and review focus
- Surface estimates may include buildings; unknown ground blocks AGL conversion rather than assuming zero.
- Takeoff is an editable WGS84 estimate, with export reference requiring confirmation.
- Dragged shots keep known AGL and recompute target orientation; unknown ground produces unknown AGL without inventing a height.
- Map operations cannot land in a different project or overwrite a newer edit after async sampling.
- Native consumer codes remain experimental; this task does not broaden DJI export lens compatibility.
- Save current project before switching; failures retain current data. Imported projects receive fresh IDs, validate every shot and never overwrite an existing project.
- Keep English and Traditional Chinese UI; JSON backups contain parameters rather than map imagery.

### Task 1: Model and geometry
- [x] Test altitude conversion, ENU look-at including overhead/limits, target/takeoff round trip and v1 compatibility.
- [x] Add optional position models and pure editing operations.

### Task 2: Projects
- [x] Test create/open/copy/import, failed saves, duplicate IDs and invalid JSON.
- [x] Serialize save operations; add safe transitions and project manager UI with rename, JSON backup/import.
- [x] Integrate opened project with profile, clock, view, plan and export state.

### Task 3: Map editing and altitude UI
- [x] Test guarded edits and UI AGL conversion.
- [x] Add drag gestures, map target and takeoff picking, indicators, sampling and manual reference edit.
- [x] Connect takeoff to KMZ reference; document estimates and operation.

### Task 4: Verification
- [x] Full tests, typecheck/build, browser editing and independent review.

## Verification result

212 tests across 49 files passed; TypeScript and production build passed. Browser verified surface drag retaining 60 m AGL, automatic target orientation, takeoff markers and project copy with live view. Independent review findings fixed with regression coverage. JSON download was initiated in browser, but its automation download event timed out; backup serialization/import validation are covered by automated tests.
