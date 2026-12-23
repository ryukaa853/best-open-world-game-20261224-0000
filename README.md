# best-open-world-game-20261224-0000

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/ryukaa853/best-open-world-game-20261224-0000/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/ryukaa853/best-open-world-game-20261224-0000/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Auralis — The Shattered Vale**: a complete open-world adventure in pure canvas JavaScript, no dependencies, no build step. Roam a seeded 220×220-tile Vale across 8 biomes (meadow, Whisperwood forest, Gilded Dunes, Frostmere snow, Mire of Sorrows, Mirror Lake, Ashen Peaks, the scorched Wyrm Scar) and 8 named landmarks joined by roads — Emberfall Village, Sunspire Tower, Dune Bazaar, Frostmere Hold, the Sunken Shrine, Lantern Port, Elder Grove and the Ash Wyrm Roost.

- **Five-chapter main quest** told by six named NPCs: gather Sunpetals, clear the wolf road, carry a parcel across the Vale, light three sky-beacons, then face **Vexathor, the Ash Wyrm** in a boss fight with fireball volleys and a full boss HP bar.
- **Free roaming, on foot or by horse** — press F to ride Bramble at 2.2× speed; sprint, dash with i-frames, swim-edge sliding, no level walls.
- **Combat & progression**: mouse-aimed sword arcs, Fireball / Frost Nova / Heal spells, potions, XP levels, gold, blade honing at smiths, five creature types that hunt bolder at night.
- **Living world**: 6-minute day/night cycle with stars and lit windows, biome weather (rain, snow, embers), procedural WebAudio music and effects, discovery toasts, minimap + full world map with a gold quest route, inventory/journal, and browser saving.

Controls: WASD/arrows move · mouse aim, click or J swing · 1/2/3 spells · SPACE dash · SHIFT sprint · F ride · E talk/gather/light · Q potion · U hone blade at a smith · M map · I pack.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in (writes `out/game`, `out/screenshots`, `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/world.js` (seeded world generation, quests, NPCs, creatures), `game/src/render.js` (terrain, settlements, HUD, minimap, world map, title), `game/src/main.js` (state, input, combat, quests, saving), `game/src/audio.js` (procedural WebAudio). Screenshots in `screenshots/` are real captures of the running game (`?shot=cover|map|boss|pack` stages the same playable moments).

---

<sub>Entered on [make.fun](https://make.fun/?ref=8tc4hwe6&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
