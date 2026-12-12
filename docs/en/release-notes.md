# Release and Validation Notes

[ภาษาไทย](../th/release-notes.md) · [Documentation](index.md)

## 2026-12-12 — Sound Edition release (GitHub edition)

- **Release:** [`standalone-2026-12-12-sound`](https://github.com/OkayOkay101/BattleFightLegacy/releases/tag/standalone-2026-12-12-sound), built from `28a8659` with `npm run desktop:build:github:sound`. Sound effects, music, volume controls and the Credits menu are included; Reimu & Marisa are excluded.
- **File:** `BattleFight-Portable-1.0.0-no-touhou-sound.exe`, 154,242,631 bytes, SHA256 `055261aeafaae23bb374d2eae6052d0f7b63cab909d59381128c0b277fc2f02a`, Windows x64, unsigned.
- **Known issue:** 9 sound files are missing from this EXE, so those sounds do not play: shotgun, empty gun, minigun, pistol, rifle, reload, cough and two screams (`man_cough` and `man_scream1` are referenced many times in `game.json`). Audio files are not stored in Git, and the build machine's copy lacked `assets/modd.s3.amazonaws.com/sprites/`.
- **Before building with sound:** copy the audio files into `assets/` first, then check that the build reports `missingAudioCount: 0`.
- **Workflow removed:** `release-desktop-sound.yml` is deleted. A GitHub runner has no audio files, so it would have published an EXE without sound.

## Sound settings and opt-in sound build

- **Menu and in-game controls:** sound and music on/off toggles and volume sliders. The in-game controls sit below the FPS overlay so they do not overlap it.
- **Live changes:** music volume and sound toggles apply during play. Looping sounds are rescaled, paused when muted and resumed on unmute.
- **Build:** the default desktop build still removes audio. `npm run desktop:build:github:sound` keeps it.
- **Known gap:** a looping sound that the game stopped while muted resumes when unmuted.

**Validation:** `node --test test/audio-settings.test.js test/kill-feed-ui.test.js` passed 15/15. T2 verification gate PASS with mutation 58/60 (0.9667). Commit `10b443b`, merge of `main` in `9d9661f`. Not verified: audible loop playback by ear, and the EXE rebuilt from the final merge commit.

## 2026-11-25 — Minimal Dark Glass UI Rework

- **Design System (`assets/css/legacy-glass.css`):** Added a unified Minimal Dark Glass stylesheet (`rgba(8, 15, 29, 0.72)` with `backdrop-filter: blur(14px)` and `#38bdf8` cyan accents) across all menus, HUD panels, modals, and the Custom Units / Solo Test editors while preserving all existing DOM IDs.
- **Unified Top-Left Tools Hub (`src/index.ejs`, `src/templates/dev-console.ejs`):** Consolidated the floating language selector and Dev Console toggle into `#bf-tools-hub` / `#bf-tools-drawer` (also toggleable via `F9`).
- **Menu, Lobby & Spectator (`src/templates/menu.ejs`):** Restyled `#training-demo-settings`, `.train-dashboard`, `.demo-options`, `#training-demo-spectator`, and `#training-demo-stats` into dark glass cards.
- **In-Game HUD, Chat & Kill Feed (`src/templates/gui.ejs`, `src/templates/chat.ejs`, `KillFeedUiComponent.js`, `UnitUiComponent.js`):**
  - Chat auto-fades after 6s of inactivity (`.bf-chat-faded`) and wakes on new messages, hover, or `Enter`.
  - Kill feed caps at 4 visible compact entries and auto-removes entries after 4.5s.
  - Attribute bar labels updated to high-contrast `#f8fafc` text.
- **Pixi In-World HUD (`PixiAttributeBar.js`, `IgePixiFloatingText.js`, `MinimapComponent.js`):** Slimmed overhead unit bars (`7px` height, `72px` width), refined floating combat text (`14px` sans-serif with `#080f1d` stroke), and moved the minimap to the top-right (`y = 44`) so it never overlaps bottom-left chat.

**Validation:** HTTP `200 OK` on `/` and `/assets/css/legacy-glass.css`, `node --check` passed on all 5 edited JS files, `npm run test:desktop` passed 21/21, `npm run test:desktop:runtime` passed 1/1, and headless Chrome (`1440×900`) captures of Menu/Lobby, Tools Drawer, Custom Units, and Character Selection / In-Game HUD completed with 0 runtime errors.

**Portable EXE built (GitHub edition):** `dist/portable/BattleFight-Portable-1.0.0-no-touhou.exe`, 128,792,636 bytes, SHA256 `3b1d5b1b83c644b24d71531a34ab47625eaca59c88a512ae2894eac86621df65`, Windows x64, unsigned (`fallbackUnitCount: 0`, `missingSourceVisualCount: 0`). Published as `standalone-2026-11-25`.

## 2026-10-20 — Solo Test and Morrow

Commit `39afe69` on `codex/battlefight-bots`.

- **Solo Test:** an isolated arena with no bots for any of the 45 menu characters, no saved custom unit required. It adds stationary target dummies, death/respawn, reset and an owned process that shuts down with the session. The menu opens it in a popup (browser) or through Electron IPC.
- **Morrow:** new character with Compass Bolt, Banked shot, a route marker that expires after 7 seconds, and Atlas (800 ms warning, one hit per target, clipped at walls). Morrow is not part of production training or custom cloning.
- **Fixes found during validation:** larger projectile and marker collision/render sizes; Atlas keeps its streamed dimensions; Banked first leg and marker redirect corrected; earliest raycast hit retained; Morrow timers cleaned up with the sandbox; target dummies no longer spawn overlapping.
- **Sixth Diva and Emo & Sky:** all eight skills fire, render with valid textures and damage a target in the real browser client. Sixth Diva's self-damage is a designed health cost (10 HP per blade/shot; Hexa-Shift trades health for speed or a temporary heal). Emo & Sky's skill 3 and Brillant Catastrophe have built-in delays of up to about 6.5 seconds. The original export file still contains the older item-position scripts, remote image URLs and bullet makers that are destroyed on contact; this source has those fixes.
- **Repository:** the original `.gitignore` was restored after being overwritten, and local outputs (backups, reports, dist, video, caches, result JSON) are ignored.

**Validation:** the Solo/Morrow/projectile selection passed 17/17 on 2026-10-20 (45/45 in the 2026-10-12 QA run, see [Solo Test QA](../qa/2026-10-12-solo-test.md)). The full suite was not rerun.

**Atlas fix:** Atlas Unfolded showed its warning but never dealt damage. The game runs on Planck physics, whose `rayCast` takes `(point1, point2, callback)`, but Atlas passed the callback first, so the ray found no units and walls never clipped the line. Atlas now uses the Planck order (the Box2D order is kept for other engines) and deals its 30 damage. A regression test covers the Planck argument order.

**Portable EXE rebuilt:** `dist/portable/BattleFight-Portable-1.0.0.exe`, 129,135,705 bytes, SHA256 `8a95e53557f19bebb25e2cade757729a4a028297925b2febdf6b4d78c5b7a3eb`, Windows x64, unsigned. It includes Solo Test, Morrow, the Atlas fix and a `licenses/` folder with the Taro, browser-library and npm notices plus THIRD-PARTY-NOTICES.md. The packager now stages `/assets/morrow` images from `src/assets/morrow`, matching the source server; the build reported 0 missing visuals and 0 fallback units. Desktop tests passed 19/19 and the Electron smoke test passed 1/1.

**Renames (2026-10-21):** the Morphling weapon is now Morph, Malevolent Orchid is now Orchid, and Corkmaster is now Cork with skills Shot, Blow, Bait and Block. Only display names changed; internal variable keys did not.

**EXE play test:** the packaged server was played through the browser with input sent over the game network. A Play Game match against AI ran with a live kill feed; all Sixth Diva skills fired with visible bullets. In Solo Test, all four Emo & Sky skills rendered and damaged the dummy, and Morrow dealt 12 (Compass Bolt), 22 (Banked Delivery) and 30 (Atlas) with no script errors. The Electron window itself was covered by the smoke test, not played by hand.

## 2026-10-09 — Custom Units and Custom Weapons

- Custom Units supports all 44 playable originals with separate compiled IDs, forms, resources and player/heuristic arenas.
- Custom Weapons adds local versioned CRUD, single/spread/burst settings, per-slot selection, immutable snapshots and server-authoritative damage.
- Projectile contact dispatch fixes duplicated scripted damage. Custom pellets prevent repeated impacts and retain damage/kill ownership after shooter death. Pending bursts cancel on lifecycle changes; a pre-first-frame shot gets a valid safety deadline.
- Equipment offers native and saved custom weapons. Stardust Storm/Debris Strike are removed as extra cross-character options; PewPew's originals and previously saved compatible equipment remain supported. Native equipment is not duplicated as a saved-only option.
- English/Thai guides, API/storage reference, AI development credit and local license evidence are refreshed. Production training definitions, schemas and Champion promotion criteria are unchanged.

### Portable artifact (2026-10-09)

| Field | Verified build snapshot |
|---|---|
| File | `dist/portable/BattleFight-Portable-1.0.0.exe` |
| Platform | Windows x64, unsigned |
| Size | 127,822,333 bytes / 127.82 MB / 121.90 MiB |
| SHA256 | `790bd70ea0d5dbec366253f1b79a9515a27ea956feab471a15ab528a52a1f14d` |
| Approved seed | Champion `n-000027`, previous `n-000024`; 53 numbered policy files |
| Resource audit | 1,294 desktop-data files, 5,347 app.asar entries; no audio/Python/trainer/optimizer artifacts or missing visuals |

This EXE includes Custom Weapons and the startup/posthumous projectile fixes. It predates the latest source equipment-catalog change and this documentation refresh. No new EXE or GitHub Release is created by the documentation publication. Build again to include those later source changes. Local records are per-user data and do not become bundled sample units/weapons.

### Validation evidence and limits

The implementation's full 508-case run completed with 502 passed, two native Stardust fixture failures and four skipped opt-in training/optimizer/CLI cases. Both failures fired before the engine clock initialized. The native fixtures now wait for the real clock; the focused corrected run passed 17/17, including real Box2D single/spread/burst/native hits. The entire 508-case command was not rerun after that fixture correction.

All four long suites passed: 44-prototype runtime acceptance, native skill effects, autonomous heuristic and custom weapon matrix. The weapon matrix covers 173 root slots × three patterns × two controllers = 1,038 cases, plus 264 death/respawn cases. Measured damage is 10/50/30 for single/five-pellet/three-shot custom weapons. Exact matrix contact measurements use isolated callback injection; four additional tests exercise Box2D-generated contacts.

Source web/Electron smoke passed 2/2 and the actual portable EXE smoke passed 1/1: CRUD, language/draft preservation, saved loadout, visible sprites/projectiles, movement and owned-arena shutdown. These are representative rendered playthroughs, not 44 manual browser sessions. The portable archive passed 7-Zip integrity checking. Detailed historical evidence is in the [implementation ledger](../superpowers/plans/2026-10-09-custom-weapons-progress.md).

Replacing a native skill slot can disable its dependent mechanics; native passives can emit additional native shots. Custom content is limited to local experimental arenas. License notice gaps and unresolved asset provenance are recorded in [Licenses](licenses.md); a successful build is not a new license grant.
