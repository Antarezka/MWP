# Claude Handoff — Integrate the RPG into Merzkava Pocket

**Priority: mandatory before continuing RPG integration.**  
**Active implementation / target branch: `rpg/wip-v15`**  
**Repository: `Antarezka/Merzkava-Pocket`**  
**Scope: integrate the new RPG into the existing Pocket Game destination while preserving the established Pocket app structure.**

> **Branch correction:** Continue from `rpg/wip-v15`. This is the branch containing the latest RPG implementation and updated Game-menu work. `claude-today2` is the cleanup/handoff branch and is **not** the target for continuing RPG implementation. Do not switch the work back to `claude-today2`, and do not use it as the implementation baseline.

## Exact Pocket app-shell reference — Build #429

Use the published Pocket release below as a historical/reference baseline for the existing app shell, not as a replacement for the current RPG working branch:

- Release: **Merzkava Pocket Build #429**
- Version: **v.0.01.007-4aa649d**
- Release tag: `pocket-build-429`
- Release/source commit: `4aa649d`
- APK: [Merzkava-Pocket-Build-429-4aa649d.apk](https://github.com/Antarezka/Merzkava-Pocket/releases/download/pocket-build-429/Merzkava-Pocket-Build-429-4aa649d.apk)
- Published: **2026-11-12 09:41:46 UTC**

Do not reset `rpg/wip-v15` to this tag or recreate the app from this release. Begin by inspecting the current `rpg/wip-v15` branch, its latest commit, and its actual files. Use Build #429 only to understand/compare the established Pocket app shell where useful. If a newer approved Pocket release exists, verify it before changing the reference baseline. Do not build or publish an APK without the user's explicit approval.

## Critical integration rule — preserve the existing Pocket app flow

The main Merzkava Pocket application flow already exists. The user described it to explain where the RPG belongs, **not** to request that Claude rebuild or redesign it.

Preserve and follow this existing app flow exactly:

`Application Login → Floating Menu (existing permission handling) → Application Homepage → Existing Game Menu`

- Application Login is the Pocket app's existing authentication/session entry.
- Floating Menu is existing app navigation and permission handling. It is **not** an RPG screen.
- The Application Homepage and its existing navigation are already part of the app.
- The existing **Game** menu is the RPG's entry point.
- Do not recreate, replace, reorder, relocate, or redesign these app-level screens, menus, routes, or permission flows.
- Do not create a separate standalone RPG app, duplicate the Pocket login, or add a second app-level navigation shell.
- Inspect the actual current branch implementation and mount/open the RPG through the existing Game-menu route/entry point.
- Keep unrelated Pocket features and their existing behavior intact.

## RPG flow — begins only after selecting the existing Game menu

The RPG owns its own game-level flow inside the existing Game destination. Follow the approved RPG design and the latest user-supplied HTML reference for its screens and interactions.

The integration boundary is:

`Existing Pocket Game Menu → RPG Game Login Gate → Game Login / New Game Password Registration → RPG Game Main Menu`

The RPG Main Menu contains:

- **New Game**
- **Continue Game**
- **Settings**

For a new game, follow the RPG's designed sequence:

`New Game → Character Customization → World / Starting Power Selection → Selected Starting Territory / Homebase → Existing Opening Sequence`

Do not move the RPG login gate or RPG screens into the Pocket app's Application Login, Floating Menu, or Homepage flow. Do not turn the Floating Menu into a game menu.

## Required outcome

The existing Pocket app must open the new RPG as the sole gameplay experience when the user selects its existing **Game** menu. Remove legacy Game implementation from the active Game runtime where it conflicts with or duplicates the replacement RPG.

Treat the old **map/world scene, character/player implementation, character selection/customization, wardrobe/outfit/shop UI, and their old gameplay flows** as legacy content only where they belong to the retired implementation. Remove obsolete runtime wiring, routes, menu entries, scene registrations, and game-only assets/code when they are no longer referenced. Do not merely hide old screens behind disabled buttons.

Do not delete shared Pocket app-shell systems or unrelated features as part of legacy Game cleanup.

## User-supplied latest HTML reference — authoritative for the new RPG

The user has supplied the latest HTML reference directly in the active Claude session. **Use that HTML as the primary and authoritative reference for the new RPG**—including its intended game interface, structure, screens, and navigation/interaction flow.

The HTML is supplied inside Claude's session and is intentionally **not stored in this GitHub repository**. Do not search the repository for it or assume it is missing. Follow the HTML received in the active Claude session rather than reconstructing the new RPG from legacy game documentation or old Pocket game assets.

The repository branch is the current Pocket app/RPG implementation and integration workspace; the supplied HTML remains the authoritative design reference for the new RPG.

## RPG design and development source-of-truth — mandatory

The RPG implementation must follow the user's current Merzkava documentation hierarchy. These sources have different responsibilities and must not be merged into one authority:

### 1. V19 — Master Design Reference (design authority)

Use the exact current master document:

`V19_Merzkava_Master_Design_Reference_V20_Synced_2026-11-28.html`

V19 is the authoritative source for approved RPG design and canon, including:

- Game systems, mechanics, rules, progression, and system relationships.
- Character classes, abilities, equipment, resources, combat, survival, and world/gameplay behaviour.
- Approved UI/UX and visual specifications.
- The V20-synchronized design clarifications incorporated into the V19 master.

When implementing an RPG feature, inspect the relevant V19 section and follow its current approved requirements. Do not substitute older drafts, legacy Pocket gameplay, RP-only rules, assumptions, or unapproved suggestions for V19. If a later explicit owner decision changes a V19 rule, follow that decision and record the discrepancy rather than silently rewriting unrelated canon.

### 2. V20 — Development Tracker (implementation-status authority)

Use the latest user-provided archive:

`13_V20_DEV_TRACKER.zip`  
(containing `13_V20_DEV_TRACKER.md`)

This exact latest archive is the active Development Tracker. Do not substitute an older duplicate or earlier V20 tracker file found elsewhere.

V20 governs:

- Stable task IDs and task breakdown.
- Current implementation status and progress.
- What is currently being worked on, what exists, what remains, and the next action.
- Acceptance criteria, test evidence, blockers, and completion reporting.

Keep implementation status separate from design intent. A feature being specified in V19 does not mean it has been implemented. Do not mark a task DONE/VERIFIED merely because code or a mock-up exists; use the tracker's status rules and require actual validation evidence.

### 3. How V19 and V20 must work together

- **V19 answers: what should the RPG be and how should it behave?**
- **V20 answers: what has actually been implemented, what is in progress, and what remains to be done or tested?**
- Implement against V19; plan, track, test, and report against the latest V20.
- Do not copy transient task statuses, progress notes, or test evidence into V19 as design requirements.
- Do not treat V20 task descriptions as permission to alter approved V19 design.
- If V19 and V20 appear inconsistent, inspect the latest owner-approved context. Preserve V19 as design authority and V20 as progress authority; flag unresolved conflicts instead of guessing.
- Before starting a task, locate its V20 task ID (or create/record a properly scoped task in V20 if one does not exist), inspect its corresponding V19 requirement, then inspect the current `rpg/wip-v15` implementation.
- After work, update the relevant V20 task with truthful status, remaining work, and test evidence. Do not update the V19 master merely to record development progress.

### 4. Keep Pocket integration scope separate from RPG design scope

This handoff governs the Pocket integration boundary and branch selection. It does not replace V19 or V20 and does not authorize changing RPG design to fit legacy Pocket gameplay.

The existing Pocket app flow described above remains unchanged. Integrate the RPG through its existing Game destination while preserving the RPG's V19-defined design and tracking implementation through V20.

## Replacement integration gate

1. Inspect the current `rpg/wip-v15` branch and identify its current Game-menu route, app shell, RPG files, entry point, assets, dependencies, and launch/return flow before editing.
2. Preserve the existing Application Login → Floating Menu → Homepage → Game Menu flow. Do not reimplement it.
3. Integrate/open the RPG through the existing Game-menu route as the sole gameplay experience.
4. Keep the RPG Game Login Gate and RPG Main Menu inside the Game destination, not in the Pocket app-level navigation.
5. Verify that no retired legacy map, character, or wardrobe screen can still be reached through navigation, deep links, fallback routes, or stale cached assets.
6. Test a clean install and an update install. Confirm that saved app settings and unrelated user data are not accidentally erased.
7. Do not overwrite newer RPG implementation in `rpg/wip-v15` with older cleanup-branch files or Build #429 source.

## Preserve these independent Pocket app features

Do **not** remove, merge, or redesign these while integrating the RPG:

- Existing Application Login and its session/authentication behavior.
- Floating Menu and its existing permission handling and interaction/visual behavior.
- Application Homepage and existing app-level navigation.
- Home menu entries: **Game**, **Daily Login**, and **Settings**. Daily Login remains a separate top-level destination, never a subsection of Game.
- Audio system, CRI/ADX playback, vinyl player, notification controls, and user audio files.
- APK updater, download/recovery behavior, and old-build cleanup.
- App shell, theme/settings, loading transition, and other non-game infrastructure.

Only make a change to one of these systems if a direct technical dependency makes it unavoidable; inspect and explain that dependency before changing it. Do not make speculative cleanup changes.

## Reference material versus active implementation

Do not restore retired legacy game design/catalog references or implementation from Git history as a substitute for the new RPG. The new RPG must follow the latest HTML supplied directly in the active Claude session. Keep shared Pocket app-shell assets and resources that are unrelated to gameplay.

## Completion report required

Before declaring the replacement integrated, report:

- The exact branch used and its starting commit.
- Which legacy Game files, routes, scenes, and assets were removed or archived.
- Which Pocket app-shell and independent features were preserved.
- Confirmation that the existing Application Login → Floating Menu → Homepage → Game Menu flow was not rebuilt or altered.
- The RPG's entry point and integration boundary inside the existing Game menu.
- Clean-install and update-install test results, including anything not tested.

**Do not build or publish an APK as part of this handoff note.**

## Historical cleanup checkpoint — performed on `claude-today2`

The earlier cleanup checkpoint was recorded on `claude-today2`, where the Game destination had been reduced to an integration placeholder:

- **Put Entire RPG Game Here**
- **Start from Main Menu.**

That checkpoint is historical context only. It does not make `claude-today2` the current target branch. Verify the current state of `rpg/wip-v15` directly; do not assume the placeholder or every cleanup detail is identical across branches.

The following legacy Game runtime files were recorded as deleted on the cleanup branch:

- `review-apk/web/src/economy.js` and `economy.css`
- `review-apk/web/src/home-base.js` and `home-base.css`
- `review-apk/web/src/wardrobe-shop.js`
- `review-apk/test/wardrobe-shop.test.js`
- `review-apk/art/world-archive.px.js`
- `review-apk/art/human-character-base.px.js`
- `review-apk/art/human-appearance-layers.px.js`
- `review-apk/scripts/build-world-assets.mjs`

The cleanup report stated that the app entry file no longer imported or mounted those deleted gameplay modules and that Daily Login remained separate. **Re-verify these facts on `rpg/wip-v15` before relying on them.** Do not copy the old cleanup-branch state over the RPG branch.

No APK was built or published as part of that cleanup.

## Legacy reference cleanup — historical record

The cleanup branch also recorded removal of the old `docs/game/` tree and `docs/design/CHARACTER_PIXEL_BASE_EIGHT_DIRECTIONS.md`. Do not restore these as the design basis for the new RPG. Follow the latest HTML supplied in the active Claude session.
