// world.js — seeded generation of the Vale of Auralis: biomes, landmarks,
// roads, props, NPCs, quests and creatures. Pure data, no rendering.
export const TILE = 32;
export const WORLD_W = 220;          // tiles
export const WORLD_H = 220;
export const WORLD_PX_W = WORLD_W * TILE;
export const WORLD_PX_H = WORLD_H * TILE;

// Deterministic PRNG (mulberry32) so every visit sees the same Vale.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value-noise field sampled from a coarse random grid.
export function makeNoise(rng, cells) {
  const grid = [];
  for (let i = 0; i <= cells; i++) {
    grid.push([]);
    for (let j = 0; j <= cells; j++) grid[i].push(rng());
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, y) {           // x,y in 0..1
    const gx = Math.min(cells - 0.001, Math.max(0, x * cells));
    const gy = Math.min(cells - 0.001, Math.max(0, y * cells));
    const ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = smooth(gx - ix), fy = smooth(gy - iy);
    const a = grid[iy][ix], b = grid[iy][ix + 1];
    const c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export const BIOMES = {
  water:  { name: 'Mirror Lake',    colors: ['#2e6fb7', '#3579c4', '#2a66a8'] },
  sand:   { name: 'Gilded Dunes',   colors: ['#e3c07a', '#dcb66c', '#e9cb8c'] },
  meadow: { name: 'Emberfall Meadow', colors: ['#6fae4e', '#79ba57', '#64a245'] },
  forest: { name: 'Whisperwood',    colors: ['#3f7d3a', '#478a41', '#386f34'] },
  swamp:  { name: 'Mire of Sorrows', colors: ['#5c7350', '#647c56', '#526848'] },
  snow:   { name: 'Frostmere Reach', colors: ['#e8eef4', '#dde7f0', '#f2f6fa'] },
  rock:   { name: 'Ashen Peaks',    colors: ['#8a8378', '#948c7f', '#7e776c'] },
  lava:   { name: 'Wyrm Scar',      colors: ['#4a3436', '#54393b', '#3f2c2e'] },
};

// Landmarks the player can discover; tx,ty are tile coordinates.
export const LANDMARKS = [
  { id: 'village', name: 'Emberfall Village', tx: 52,  ty: 128, kind: 'village', icon: '⌂' },
  { id: 'tower',   name: 'Sunspire Tower',    tx: 96,  ty: 70,  kind: 'tower',   icon: '♜' },
  { id: 'bazaar',  name: 'Dune Bazaar',       tx: 168, ty: 150, kind: 'bazaar',  icon: '⛺' },
  { id: 'frost',   name: 'Frostmere Hold',    tx: 60,  ty: 34,  kind: 'hold',    icon: '❄' },
  { id: 'shrine',  name: 'Sunken Shrine',     tx: 150, ty: 96,  kind: 'shrine',  icon: '✦' },
  { id: 'roost',   name: 'Ash Wyrm Roost',    tx: 184, ty: 44,  kind: 'roost',   icon: '🐉' },
  { id: 'grove',   name: 'Elder Grove',       tx: 34,  ty: 84,  kind: 'grove',   icon: '🌳' },
  { id: 'port',    name: 'Lantern Port',      tx: 118, ty: 186, kind: 'port',    icon: '⚓' },
];

// Roads connect the settlements; the quest route is drawn over them.
export const ROADS = [
  ['village', 'tower'], ['village', 'grove'], ['village', 'port'],
  ['tower', 'frost'], ['tower', 'shrine'], ['shrine', 'bazaar'],
  ['bazaar', 'port'], ['shrine', 'roost'], ['frost', 'roost'],
];

export function landmarkById(id) { return LANDMARKS.find((l) => l.id === id); }

// The five-chapter main quest chain, told by the people of the Vale.
export const QUESTS = [
  { id: 'herbs', giver: 'Elder Mira', title: 'Chapter I — Herbs for the Sick',
    text: 'Gather 5 Sunpetal herbs glowing in the meadow east of Emberfall.',
    kind: 'gather', target: 'herb', need: 5, rewardGold: 40, rewardXp: 60 },
  { id: 'wolves', giver: 'Captain Rho', title: 'Chapter II — Teeth in the Dark',
    text: 'Slay 4 Ash Wolves prowling the Whisperwood road to Sunspire.',
    kind: 'slay', target: 'wolf', need: 4, rewardGold: 70, rewardXp: 110 },
  { id: 'parcel', giver: 'Postmaster Fen', title: 'Chapter III — A Parcel for the Dunes',
    text: 'Carry Fen’s parcel across the Vale to the Dune Bazaar (follow the gold route).',
    kind: 'reach', target: 'bazaar', need: 1, rewardGold: 120, rewardXp: 160 },
  { id: 'beacons', giver: 'Warden Sella', title: 'Chapter IV — Light the Beacons',
    text: 'Light the 3 sky-beacons: Sunspire, Frostmere and the Sunken Shrine (press E).',
    kind: 'beacon', target: 'beacon', need: 3, rewardGold: 180, rewardXp: 240 },
  { id: 'wyrm', giver: 'Elder Mira', title: 'Chapter V — The Ash Wyrm',
    text: 'Face Vexathor, the Ash Wyrm, at its roost in the north-east peaks. End the burning.',
    kind: 'boss', target: 'wyrm', need: 1, rewardGold: 500, rewardXp: 600 },
];

export const NPCS = [
  { name: 'Elder Mira', role: 'Village Elder', landmark: 'village', dx: -2, dy: -1, color: '#b565d8',
    lines: ['The Vale was whole once, wanderer. Then the Wyrm cracked the sky.',
            'Sunpetals bloom east of here — bring me five, and I will trust you with more.'] },
  { name: 'Captain Rho', role: 'Road Captain', landmark: 'village', dx: 3, dy: 2, color: '#d8574a',
    lines: ['Wolves own the Whisperwood road now. Four pelts and the road is ours again.',
            'Hold SHIFT to sprint. SPACE dashes through a bite. Remember that.'] },
  { name: 'Postmaster Fen', role: 'Postmaster', landmark: 'village', dx: 1, dy: -3, color: '#4a90d8',
    lines: ['This parcel must reach the Dune Bazaar. Press M — the gold route knows the way.',
            'Press F to ride your horse, Bramble. The Vale is wide; hooves help.'] },
  { name: 'Warden Sella', role: 'Beacon Warden', landmark: 'tower', dx: 2, dy: 2, color: '#e0a83c',
    lines: ['Three beacons, three flames. Light them and the Wyrm loses its shadow.',
            'Your fireball (key 1) grows with every level. Spend gold at any smith.'] },
  { name: 'Smitha Bram', role: 'Blacksmith', landmark: 'bazaar', dx: -3, dy: 1, color: '#8a8f98',
    lines: ['Press U near me and I will hone that blade for 60 gold. Sharper every time.',
            'Potions: Q drinks one. Do not face the Wyrm without three.'] },
  { name: 'Old Tam', role: 'Ferryman', landmark: 'port', dx: 0, dy: -2, color: '#3caea3',
    lines: ['Mirror Lake hides the Sunken Shrine. Its beacon still burns under the reeds.',
            'Rain over the mire, snow over Frostmere — the Vale dresses for every road.'] },
];

export const CREATURE_TYPES = {
  wolf:   { name: 'Ash Wolf',   hp: 42,  dmg: 9,  speed: 118, xp: 26, gold: 8,  color: '#6b6f78', r: 15, aggro: 230 },
  slime:  { name: 'Mire Slime', hp: 55,  dmg: 7,  speed: 62,  xp: 20, gold: 6,  color: '#57b06a', r: 17, aggro: 190 },
  bandit: { name: 'Dune Bandit', hp: 78, dmg: 13, speed: 96,  xp: 44, gold: 26, color: '#c98a3c', r: 15, aggro: 260 },
  wraith: { name: 'Frost Wraith', hp: 95, dmg: 16, speed: 88, xp: 70, gold: 34, color: '#a8c8e8', r: 16, aggro: 280 },
  wyrm:   { name: 'Vexathor, the Ash Wyrm', hp: 950, dmg: 24, speed: 74, xp: 600, gold: 500, color: '#b03a2e', r: 46, aggro: 520 },
};

// Build the tile grid: elevation + moisture decide each tile's biome.
// Landmark surroundings are flattened to friendly ground so towns sit well.
export function generateWorld(seed = 20261224) {
  const rng = makeRng(seed);
  const elevation = makeNoise(rng, 14);
  const moisture = makeNoise(rng, 11);
  const detail = makeNoise(rng, 40);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const biomeIds = Object.keys(BIOMES);
  const idOf = (name) => biomeIds.indexOf(name);
  for (let ty = 0; ty < WORLD_H; ty++) {
    for (let tx = 0; tx < WORLD_W; tx++) {
      const nx = tx / WORLD_W, ny = ty / WORLD_H;
      // The Vale is an island: edges sink into the lake-sea.
      const edge = Math.min(nx, ny, 1 - nx, 1 - ny);
      let e = elevation(nx, ny) * 0.75 + detail(nx, ny) * 0.25;
      e -= Math.max(0, 0.10 - edge) * 3.2;
      // North is cold, south-east is dry: latitude + longitude climate.
      const cold = 1 - ny;
      const dry = nx * 0.7 + ny * 0.45;
      const m = moisture(nx, ny);
      let biome;
      if (e < 0.235) biome = 'water';
      else if (e < 0.282) biome = 'sand';
      else if (e > 0.80) biome = cold > 0.72 ? 'snow' : 'rock';
      else if (cold > 0.80 && e > 0.52) biome = 'snow';
      else if (dry > 0.92 && m < 0.55) biome = 'sand';
      else if (m > 0.66 && e < 0.5) biome = 'swamp';
      else if (m > 0.52) biome = 'forest';
      else biome = 'meadow';
      // The Wyrm Scar: scorched ground around the roost.
      const roost = landmarkById('roost');
      const dr = Math.hypot(tx - roost.tx, ty - roost.ty);
      if (dr < 13 && biome !== 'water') biome = dr < 8 ? 'lava' : 'rock';
      tiles[ty * WORLD_W + tx] = idOf(biome);
    }
  }
  // Flatten a clearing around every landmark.
  for (const lm of LANDMARKS) {
    const ground = lm.id === 'bazaar' ? 'sand' : lm.id === 'frost' ? 'snow'
      : lm.id === 'roost' ? 'lava' : lm.id === 'shrine' ? 'swamp' : 'meadow';
    for (let ty = lm.ty - 6; ty <= lm.ty + 6; ty++) {
      for (let tx = lm.tx - 6; tx <= lm.tx + 6; tx++) {
        if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) continue;
        if (Math.hypot(tx - lm.tx, ty - lm.ty) <= 6) tiles[ty * WORLD_W + tx] = idOf(ground);
      }
    }
  }
  return { tiles, biomeIds, rng };
}

export function biomeAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return 'water';
  return world.biomeIds[world.tiles[ty * WORLD_W + tx]];
}
export function isWalkable(world, px, py) {
  const b = biomeAt(world, Math.floor(px / TILE), Math.floor(py / TILE));
  return b !== 'water';
}

// Scatter decorative + interactive props with the seeded rng.
export function scatterProps(world) {
  const rng = makeRng(987654);
  const props = [];
  for (let i = 0; i < 5200; i++) {
    const tx = 2 + Math.floor(rng() * (WORLD_W - 4));
    const ty = 2 + Math.floor(rng() * (WORLD_H - 4));
    const b = biomeAt(world, tx, ty);
    if (b === 'water') continue;
    const nearTown = LANDMARKS.some((l) => Math.hypot(l.tx - tx, l.ty - ty) < 7);
    let kind = null;
    const roll = rng();
    if (b === 'forest' && roll < 0.72) kind = 'pine';
    else if (b === 'meadow' && roll < 0.30) kind = roll < 0.10 ? 'oak' : 'flowers';
    else if (b === 'snow' && roll < 0.4) kind = 'snowpine';
    else if (b === 'sand' && roll < 0.22) kind = roll < 0.08 ? 'palm' : 'cactus';
    else if (b === 'swamp' && roll < 0.4) kind = 'reeds';
    else if ((b === 'rock' || b === 'lava') && roll < 0.35) kind = 'boulder';
    if (!kind || (nearTown && (kind === 'pine' || kind === 'oak'))) continue;
    props.push({ kind, x: tx * TILE + 6 + rng() * 20, y: ty * TILE + 6 + rng() * 20, s: 0.8 + rng() * 0.55, seed: rng() });
  }
  // Sunpetal herbs for Chapter I, east of Emberfall.
  const herbs = [];
  for (let i = 0; i < 9; i++) {
    herbs.push({ x: (66 + rng() * 22) * TILE, y: (112 + rng() * 30) * TILE, taken: false });
  }
  // Houses and stalls ring each settlement.
  const buildings = [];
  for (const lm of LANDMARKS) {
    if (lm.kind === 'roost' || lm.kind === 'grove') continue;
    const count = lm.kind === 'village' ? 9 : lm.kind === 'bazaar' ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rng() * 0.5;
      const dist = (3.4 + rng() * 2.2) * TILE;
      buildings.push({
        x: lm.tx * TILE + Math.cos(ang) * dist, y: lm.ty * TILE + Math.sin(ang) * dist,
        w: 44 + rng() * 26, h: 36 + rng() * 18, seed: rng(),
        roof: ['#a44a3a', '#7a5c3e', '#4a6b8a', '#8a4a6b'][Math.floor(rng() * 4)],
        tent: lm.kind === 'bazaar',
      });
    }
  }
  return { props, herbs, buildings };
}

// Creatures haunt the biomes that suit them; the Wyrm waits at its roost.
export function spawnCreatures(world) {
  const rng = makeRng(13579);
  const creatures = [];
  const plan = [
    ['wolf', 26, ['forest', 'meadow']], ['slime', 20, ['swamp', 'meadow']],
    ['bandit', 18, ['sand', 'meadow']], ['wraith', 14, ['snow', 'rock']],
  ];
  for (const [type, count, homes] of plan) {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 4000) {
      const tx = 4 + Math.floor(rng() * (WORLD_W - 8));
      const ty = 4 + Math.floor(rng() * (WORLD_H - 8));
      if (!homes.includes(biomeAt(world, tx, ty))) continue;
      if (LANDMARKS.some((l) => Math.hypot(l.tx - tx, l.ty - ty) < 10)) continue;
      const t = CREATURE_TYPES[type];
      creatures.push({ type, x: tx * TILE, y: ty * TILE, hp: t.hp, maxHp: t.hp,
        vx: 0, vy: 0, wanderA: rng() * Math.PI * 2, wanderT: rng() * 3,
        hitT: 0, atkT: 0, dead: false, seed: rng() });
      placed++;
    }
  }
  // A guaranteed wolf pack on the Whisperwood road for Chapter II.
  for (let i = 0; i < 5; i++) {
    const t = CREATURE_TYPES.wolf;
    creatures.push({ type: 'wolf', x: (70 + i * 4) * TILE, y: (102 - i * 3) * TILE,
      hp: t.hp, maxHp: t.hp, vx: 0, vy: 0, wanderA: i, wanderT: 1, hitT: 0, atkT: 0, dead: false, seed: rng() });
  }
  const roost = landmarkById('roost');
  const w = CREATURE_TYPES.wyrm;
  creatures.push({ type: 'wyrm', x: roost.tx * TILE, y: roost.ty * TILE, hp: w.hp, maxHp: w.hp,
    vx: 0, vy: 0, wanderA: 0, wanderT: 0, hitT: 0, atkT: 0, dead: false, seed: 0.5, boss: true });
  return creatures;
}

export const BEACONS = [
  { id: 'beacon-tower', name: 'Sunspire Beacon', landmark: 'tower', lit: false },
  { id: 'beacon-frost', name: 'Frostmere Beacon', landmark: 'frost', lit: false },
  { id: 'beacon-shrine', name: 'Sunken Beacon', landmark: 'shrine', lit: false },
];
