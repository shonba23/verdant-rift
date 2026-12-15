# Where things live

Entry: `index.html` -> `js/main.js` (boot, chapter registration). Engine loop: `js/core/GameEngine.js` (fixed 120 Hz step).

## js/core
- `Constants.js` physics values, colour palettes, keybinds, quality presets
- `RenderPipeline.js` WebGL2 renderer, shadows, quality; `PostProcessStack.js` bloom/tonemap passes
- `PhysicsWorld.js` AABB physics solver
- `InputManager.js` keyboard/mouse/gamepad; `SaveSystem.js` saves and settings
- `AssetManager.js` loads `.glb` models from `public/assets/models/`
- `TextureFactory.js` procedural textures; `SanctuarySurfaces.js` Sanctuary floor/walls/archways/torches
- `ConceptKit.js` shared stone / verdigris bronze / wood / rune materials for the concept-sheet assets
- `EnvironmentDirector.js` biome lighting and fog; `SanctuaryPolishController.js` boot and zone-0 handoff
- `CinematicDirector.js` story intro; `CinematicAudioEngine.js`, `AudioManager.js`, `MusicManager.js` sound
- `VoiceManager.js` plays SYLVA's MP3 lines (`public/assets/voice/`)
- `DiagnosticsProfiler.js` debug telemetry

## js/entities
- `Rift.js` portals: placement, transit, portal view
- `ArcaneMechanics.js` Stalker Blooms, prisms, beams, Aether Currents, Chronos Domes + amber ChronosTunnel, lifts/shuttles
- `SanctuaryObjects.js` relics, floor buttons (SunstonePedestal), sliding doors (SanctuaryGate), wayshrines, lore stones
- `SylvaSpirit.js` SYLVA's ghost body; `Entity.js` base class

## js/player
- `PlayerController.js` first-person movement and camera
- `RiftHand.js` the right-hand gauntlet (pose, motion); hand model is shon's Meshy "Rift Gauntlet" GLB (15 Dec, keeps its own vambrace); `RiftGauntlet.js` procedural fallback (unused); `RiftVambrace.js` bronze forearm for GLBs without one (unused); `RiftWarden.js` the player's body

## js/world
- `ZoneBuilder.js` builds level geometry from zone data (huge file)
- `WorldStreamer.js` loads/unloads zones, per-frame world update
- `RuinProps.js` ruins and Heartwood Tree; `ArchRibKit.js` banded stone ceiling ribs (room arches, ctx.ruinArchRib)
- `zones/PrologueZones.js` levels 0-2; `zones/Chapter<N>Zones.js` two levels each (Ch1 = 3-4 ... Ch8 = 17-18)

## js/ui
- `UIManager.js` menus, HUD, settings, keybind remapper; `SanctuaryPolishUI.js` menu polish, quit dialog

## Other
- `css/style.css` UI styles; `site/` landing page (Pages root); `electron/` desktop shell
- `tests/unit/` Vitest; `tests/solves/z<N>.js` bot solutions per level; `tests/ai/` AI playtester
- `tools/voice/` SYLVA voice generation; `tools/trailer/` trailer capture
- `.github/workflows/pages.yml` test + build + deploy on push to main; `release.yml` Windows build
