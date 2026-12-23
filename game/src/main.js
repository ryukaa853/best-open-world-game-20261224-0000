// main.js — Auralis: The Shattered Vale. Game state, input, combat,
// quests, day/night + weather, saving, and the render loop.
import {
  TILE, WORLD_PX_W, WORLD_PX_H, LANDMARKS, QUESTS, NPCS, CREATURE_TYPES, BEACONS,
  generateWorld, scatterProps, spawnCreatures, landmarkById, biomeAt, isWalkable,
} from './world.js';
import {
  VIEW_W, VIEW_H, buildTerrainCanvas, drawTerrain, drawProp, drawBuilding, drawLandmark,
  drawPlayer, drawNpc, drawCreature, drawHerb, drawRoute, drawParticles, drawProjectiles,
  drawAtmosphere, drawHud, drawDialogue, drawInventory, drawWorldMap, drawTitle, drawEndScreen,
} from './render.js';
import { initAudio, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');           // screenshot staging: cover|map|boss|pack|title
const SEED = Number(params.get('seed') || 20261224);

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- state
const world = generateWorld(SEED);
const { props, herbs, buildings } = scatterProps(world);
const village = landmarkById('village');

function freshPlayer() {
  return {
    x: village.tx * TILE, y: (village.ty + 4) * TILE, vx: 0, vy: 0,
    facing: -Math.PI / 2, walkPhase: 0, moving: false, mounted: false,
    hp: 120, maxHp: 120, mana: 60, maxMana: 60,
    level: 1, xp: 0, xpNext: 100, gold: 30, potions: 3, herbs: 0,
    blade: 0, swordDmg: 16, swingT: 0, swingCd: 0, dashT: 0, dashCd: 0,
    hurtT: 0, castCd: 0,
  };
}

const state = {
  mode: 'title',                 // title | play | dead | won
  world, terrain: buildTerrainCanvas(world),
  player: freshPlayer(),
  creatures: spawnCreatures(world),
  npcs: NPCS.map((n) => {
    const lm = landmarkById(n.landmark);
    return { ...n, x: (lm.tx + n.dx) * TILE, y: (lm.ty + n.dy) * TILE, hair: '#2c2c34' };
  }),
  beacons: BEACONS.map((b) => ({ ...b })),
  questIndex: 0, questProgress: 0,
  discovered: new Set(['village']),
  kills: 0, playSeconds: 0,
  cam: { x: 0, y: 0 },
  particles: [], projectiles: [], floaters: [],
  dialogue: null, showMap: false, showPack: false,
  toast: '', toastT: 0, prompt: '',
  dayT: 0.32,                    // 0..1 across a 6-minute day
  weather: 'clear', weatherT: 40,
  zoneName: 'Emberfall Meadow', clockLabel: '☀ Morning', night: 0,
  objective: null, hasSave: false, won: false, playLabel: '0:00',
};
Object.defineProperty(state, 'quest', {
  get() { return state.questIndex < QUESTS.length ? QUESTS[state.questIndex] : null; },
});

// ---------------------------------------------------------------- saving
const SAVE_KEY = 'auralis-vale-save-v1';
function saveGame() {
  if (SHOT) return;
  try {
    const p = state.player;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      player: { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, mana: p.mana, maxMana: p.maxMana,
        level: p.level, xp: p.xp, xpNext: p.xpNext, gold: p.gold, potions: p.potions,
        herbs: p.herbs, blade: p.blade, swordDmg: p.swordDmg },
      questIndex: state.questIndex, questProgress: state.questProgress,
      discovered: [...state.discovered], kills: state.kills,
      beacons: state.beacons.map((b) => b.lit), won: state.won,
      herbsTaken: herbs.map((h) => h.taken),
    }));
  } catch { /* private mode: play on without saving */ }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    Object.assign(state.player, s.player);
    state.questIndex = s.questIndex; state.questProgress = s.questProgress;
    state.discovered = new Set(s.discovered); state.kills = s.kills;
    s.beacons.forEach((lit, i) => { state.beacons[i].lit = lit; });
    s.herbsTaken.forEach((taken, i) => { if (herbs[i]) herbs[i].taken = taken; });
    state.won = s.won;
    return true;
  } catch { return false; }
}
state.hasSave = !SHOT && (() => { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } })();

// ---------------------------------------------------------------- helpers
function toast(msg, seconds = 3.4) { state.toast = msg; state.toastT = seconds; }
function floater(x, y, str, color = '#ffffff', size = 17) {
  state.floaters.push({ x, y, str, color, size, life: 1.15 });
}
function burst(x, y, color, n = 14, speed = 130, size = 3.4, life = 0.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 34,
      color, size: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.7), maxLife: life });
  }
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clampToWorld(e, margin = 26) {
  e.x = Math.max(margin, Math.min(WORLD_PX_W - margin, e.x));
  e.y = Math.max(margin, Math.min(WORLD_PX_H - margin, e.y));
}
function tryMove(e, dx, dy) {
  // Slide along water edges instead of sticking.
  if (isWalkable(world, e.x + dx, e.y)) e.x += dx;
  if (isWalkable(world, e.x, e.y + dy)) e.y += dy;
  clampToWorld(e);
}

// The gold route always points at the current objective.
function computeObjective() {
  const q = state.quest;
  if (!q) { state.objective = null; return; }
  const p = state.player;
  if (q.kind === 'gather') {
    const left = herbs.filter((h) => !h.taken);
    state.objective = left.length ? left.reduce((a, b) => (dist(p, a) < dist(p, b) ? a : b)) : null;
  } else if (q.kind === 'slay') {
    const wolves = state.creatures.filter((c) => c.type === 'wolf' && !c.dead);
    state.objective = wolves.length ? wolves.reduce((a, b) => (dist(p, a) < dist(p, b) ? a : b)) : null;
  } else if (q.kind === 'reach') {
    const lm = landmarkById(q.target);
    state.objective = { x: lm.tx * TILE, y: lm.ty * TILE };
  } else if (q.kind === 'beacon') {
    const dark = state.beacons.filter((b) => !b.lit);
    if (!dark.length) { state.objective = null; return; }
    const pts = dark.map((b) => { const lm = landmarkById(b.landmark); return { x: lm.tx * TILE + 64, y: lm.ty * TILE + 10 }; });
    state.objective = pts.reduce((a, b) => (dist(p, a) < dist(p, b) ? a : b));
  } else if (q.kind === 'boss') {
    const boss = state.creatures.find((c) => c.boss);
    state.objective = boss && !boss.dead ? { x: boss.x, y: boss.y } : null;
  }
}

function gainXp(amount) {
  const p = state.player;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext; p.level++;
    p.xpNext = Math.round(p.xpNext * 1.45);
    p.maxHp += 16; p.hp = p.maxHp; p.maxMana += 8; p.mana = p.maxMana;
    p.swordDmg += 3;
    sfx.levelUp();
    burst(p.x, p.y - 20, '#ffd76a', 34, 170, 4, 0.95);
    floater(p.x, p.y - 66, `⭐ LEVEL ${p.level}!`, '#ffd76a', 24);
    toast(`⭐ Level ${p.level}! Health, mana and blade grow stronger.`);
  }
}

function completeQuest() {
  const q = state.quest;
  if (!q) return;
  const p = state.player;
  p.gold += q.rewardGold;
  sfx.questDone(); sfx.coin();
  burst(p.x, p.y - 24, '#ffd76a', 40, 190, 4, 1.0);
  toast(`✦ Quest complete: ${q.title}  (+${q.rewardGold} gold)`, 5);
  gainXp(q.rewardXp);
  state.questIndex++;
  state.questProgress = 0;
  if (state.quest) {
    setTimeout(() => toast(`📜 New quest — ${state.quest.title} (see tracker, top-left)`, 5), 3600);
  }
  saveGame();
}
function questEvent(kind, target) {
  const q = state.quest;
  if (!q || q.kind !== kind) return;
  if (kind === 'slay' && q.target !== target) return;
  state.questProgress++;
  if (state.questProgress >= q.need) completeQuest();
  else toast(`📜 ${q.title}: ${state.questProgress} / ${q.need}`);
}

// ---------------------------------------------------------------- combat
function damageCreature(c, dmg, knockA) {
  if (c.dead) return;
  c.hp -= dmg; c.hitT = 0.16; c.aggro = true;
  floater(c.x + (Math.random() * 24 - 12), c.y - c.r - 30, `-${Math.round(dmg)}`, '#ffd76a', c.boss ? 22 : 17);
  burst(c.x, c.y - 8, c.type === 'slime' ? '#7ed492' : '#e8574a', 10, 120, 3.2, 0.45);
  if (!c.boss) { c.x += Math.cos(knockA) * 13; c.y += Math.sin(knockA) * 13; clampToWorld(c); }
  sfx.hit();
  if (c.hp <= 0) killCreature(c);
}
function killCreature(c) {
  c.dead = true; state.kills++;
  const t = CREATURE_TYPES[c.type];
  const p = state.player;
  burst(c.x, c.y - 10, '#cfd8e8', c.boss ? 90 : 24, c.boss ? 280 : 160, 4.4, 0.9);
  burst(c.x, c.y - 10, '#ffd76a', c.boss ? 60 : 12, 150, 3.6, 0.8);
  p.gold += t.gold;
  floater(c.x, c.y - 58, `+${t.gold} 🪙  +${t.xp} XP`, '#ffe9b0', c.boss ? 24 : 16);
  gainXp(t.xp);
  if (Math.random() < 0.3 && !c.boss) { p.potions++; floater(c.x, c.y - 82, '🧪 +1 potion', '#ff9ab0', 15); }
  sfx.coin();
  if (c.boss) {
    state.won = true;
    sfx.roar(); sfx.victory();
    questEvent('boss', 'wyrm');
    setTimeout(() => { if (state.mode === 'play') state.mode = 'won'; }, 1600);
  } else {
    questEvent('slay', c.type);
  }
  saveGame();
}
function damagePlayer(dmg) {
  const p = state.player;
  if (p.dashT > 0 || state.mode !== 'play') return;   // dashing = i-frames
  p.hp -= dmg; p.hurtT = 0.35;
  floater(p.x, p.y - 64, `-${Math.round(dmg)}`, '#ff8a7a', 18);
  burst(p.x, p.y - 16, '#e8574a', 9, 110, 3.2, 0.4);
  sfx.hurt();
  if (p.hp <= 0) {
    p.hp = 0; state.mode = 'dead'; sfx.death();
  }
}
function swingSword() {
  const p = state.player;
  if (p.swingCd > 0 || p.mounted) { if (p.mounted) toast('🐎 Dismount (F) to swing your blade.'); return; }
  p.swingT = 0.22; p.swingCd = 0.34;
  sfx.swing();
  for (const c of state.creatures) {
    if (c.dead) continue;
    const d = dist(p, c);
    if (d > 86 + c.r) continue;
    let da = Math.atan2(c.y - p.y, c.x - p.x) - p.facing;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) < 1.25) damageCreature(c, p.swordDmg * (0.9 + Math.random() * 0.25), p.facing);
  }
}
function castFireball() {
  const p = state.player;
  if (p.castCd > 0) return;
  if (p.mana < 10) { toast('🔮 Not enough mana for Fireball (10).'); return; }
  p.mana -= 10; p.castCd = 0.42;
  state.projectiles.push({ x: p.x + Math.cos(p.facing) * 22, y: p.y - 18 + Math.sin(p.facing) * 22,
    vx: Math.cos(p.facing) * 540, vy: Math.sin(p.facing) * 540, r: 9,
    dmg: 26 + p.level * 5, friendly: true, life: 1.15 });
  sfx.fireball();
}
function castFrostNova() {
  const p = state.player;
  if (p.castCd > 0) return;
  if (p.mana < 18) { toast('🔮 Not enough mana for Frost Nova (18).'); return; }
  p.mana -= 18; p.castCd = 0.8;
  burst(p.x, p.y - 14, '#a8dcff', 46, 300, 4, 0.65);
  for (const c of state.creatures) {
    if (!c.dead && dist(p, c) < 168 + c.r) {
      c.slowT = 2.6;
      damageCreature(c, 18 + p.level * 4, Math.atan2(c.y - p.y, c.x - p.x));
    }
  }
  sfx.explosion();
  toast('❄ Frost Nova! Nearby foes are slowed.');
}
function castHeal() {
  const p = state.player;
  if (p.castCd > 0) return;
  if (p.mana < 22) { toast('🔮 Not enough mana to Heal (22).'); return; }
  if (p.hp >= p.maxHp) { toast('💚 Already at full health.'); return; }
  p.mana -= 22; p.castCd = 0.8;
  const healed = Math.min(p.maxHp - p.hp, 46 + p.level * 6);
  p.hp += healed;
  burst(p.x, p.y - 22, '#8affb0', 30, 110, 3.6, 0.85);
  floater(p.x, p.y - 66, `+${Math.round(healed)} HP`, '#8affb0', 19);
  sfx.potion();
}
function drinkPotion() {
  const p = state.player;
  if (p.potions <= 0) { toast('🧪 No potions left — foes sometimes drop them.'); return; }
  if (p.hp >= p.maxHp) { toast('💚 Already at full health.'); return; }
  p.potions--;
  p.hp = Math.min(p.maxHp, p.hp + 55);
  floater(p.x, p.y - 66, '+55 HP 🧪', '#ff9ab0', 18);
  burst(p.x, p.y - 20, '#ff9ab0', 18, 90, 3.4, 0.7);
  sfx.potion();
}

// ---------------------------------------------------------------- input
const keys = new Set();
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false };
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (VIEW_W / r.width), y: (ev.clientY - r.top) * (VIEW_H / r.height) };
}
canvas.addEventListener('mousemove', (ev) => { Object.assign(mouse, canvasPos(ev)); });
canvas.addEventListener('mousedown', (ev) => {
  initAudio();
  Object.assign(mouse, canvasPos(ev));
  mouse.down = true;
  if (state.mode === 'title') startGame();
  else if (state.mode === 'play') {
    if (state.dialogue) advanceDialogue();
    else swingSword();
  } else if (state.mode === 'dead' || state.mode === 'won') respawnOrRoam();
});
addEventListener('mouseup', () => { mouse.down = false; });

function startGame() {
  initAudio();
  if (state.hasSave && !SHOT) loadGame();
  state.mode = 'play';
  computeObjective();
  toast('✦ Welcome to the Vale. Follow the gold route — press M for the map.', 5);
}
function respawnOrRoam() {
  const p = state.player;
  if (state.mode === 'dead') {
    p.x = village.tx * TILE; p.y = (village.ty + 4) * TILE;
    p.hp = p.maxHp; p.mana = p.maxMana; p.mounted = false;
    p.gold = Math.max(0, p.gold - 15);
    toast('🌿 You wake in Emberfall Village (-15 gold for the herbs).');
  } else {
    toast('🏆 The free Vale is yours to roam.');
  }
  state.mode = 'play';
  saveGame();
}
function advanceDialogue() {
  const d = state.dialogue;
  if (!d) return;
  sfx.talk();
  d.index++;
  if (d.index >= d.lines.length) state.dialogue = null;
}

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) ev.preventDefault();
  if (keys.has(k)) return;
  keys.add(k);
  initAudio();
  if (state.mode === 'title') {
    if (k === 'enter') startGame();
    else if (k === 'n') { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } state.hasSave = false; startGame(); }
    return;
  }
  if (state.mode === 'dead' || state.mode === 'won') {
    if (k === 'enter') respawnOrRoam();
    return;
  }
  // play mode
  if (k === 'm') { state.showMap = !state.showMap; state.showPack = false; }
  else if (k === 'i' || k === 'tab') { state.showPack = !state.showPack; state.showMap = false; }
  else if (k === 'escape') { state.showMap = false; state.showPack = false; state.dialogue = null; }
  else if (state.dialogue && (k === 'e' || k === 'enter')) advanceDialogue();
  else if (k === 'e') interact();
  else if (k === 'j') swingSword();
  else if (k === '1') castFireball();
  else if (k === '2') castFrostNova();
  else if (k === '3') castHeal();
  else if (k === 'q') drinkPotion();
  else if (k === 'f') toggleMount();
  else if (k === 'u') upgradeBlade();
  else if (k === ' ') dash();
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));

function toggleMount() {
  const p = state.player;
  p.mounted = !p.mounted;
  sfx.dash();
  toast(p.mounted ? '🐎 You mount Bramble — 2.2× speed. F to dismount.' : '🐎 You dismount. Bramble grazes nearby.');
  burst(p.x, p.y, '#d8c9a8', 12, 80, 3, 0.5);
}
function dash() {
  const p = state.player;
  if (p.dashCd > 0 || p.mounted) return;
  p.dashT = 0.18; p.dashCd = 0.9;
  sfx.dash();
  burst(p.x, p.y - 8, '#bfe3ff', 12, 90, 3, 0.4);
}
function upgradeBlade() {
  const p = state.player;
  const smith = state.npcs.find((n) => n.name === 'Smitha Bram');
  const nearSmith = smith && dist(p, smith) < 150;
  const nearVillage = Math.hypot(p.x - village.tx * TILE, p.y - village.ty * TILE) < 300;
  if (!nearSmith && !nearVillage) { toast('⚒ Find a smith (Emberfall or Dune Bazaar) to hone your blade.'); return; }
  if (p.gold < 60) { toast('🪙 Honing costs 60 gold.'); return; }
  p.gold -= 60; p.blade++; p.swordDmg += 6;
  sfx.coin(); sfx.levelUp();
  burst(p.x, p.y - 24, '#ffe9b0', 26, 140, 3.6, 0.8);
  toast(`⚔ Blade honed to +${p.blade} (damage ${p.swordDmg}) for 60 gold.`);
  saveGame();
}

// E: talk, gather, light beacons — whichever is nearest.
function nearestInteractable() {
  const p = state.player;
  let best = null;
  const consider = (d, item) => { if (d < item.range && (!best || d < best.d)) best = { d, ...item }; };
  for (const npc of state.npcs) consider(dist(p, npc), { kind: 'npc', npc, range: 92, label: `💬 E — Talk to ${npc.name}` });
  for (const herb of herbs) if (!herb.taken) consider(dist(p, herb), { kind: 'herb', herb, range: 66, label: '🌼 E — Gather Sunpetal' });
  for (const b of state.beacons) {
    if (b.lit) continue;
    const lm = landmarkById(b.landmark);
    consider(dist(p, { x: lm.tx * TILE + 64, y: lm.ty * TILE + 10 }),
      { kind: 'beacon', beacon: b, range: 104, label: `🔥 E — Light the ${b.name}` });
  }
  return best;
}
function interact() {
  const found = nearestInteractable();
  if (!found) return;
  const p = state.player;
  if (found.kind === 'npc') {
    const q = state.quest;
    const lines = [...found.npc.lines];
    if (q && q.giver === found.npc.name) lines.push(`📜 ${q.title}: ${q.text} (${Math.min(state.questProgress, q.need)}/${q.need})`);
    state.dialogue = { npc: found.npc, lines, index: 0 };
    sfx.talk();
  } else if (found.kind === 'herb') {
    found.herb.taken = true; p.herbs++;
    burst(found.herb.x, found.herb.y - 10, '#ffd76a', 18, 100, 3.4, 0.7);
    floater(found.herb.x, found.herb.y - 44, '🌼 Sunpetal gathered', '#ffe9b0', 16);
    sfx.pickup();
    questEvent('gather', 'herb');
    saveGame();
  } else if (found.kind === 'beacon') {
    found.beacon.lit = true;
    const lm = landmarkById(found.beacon.landmark);
    burst(lm.tx * TILE + 64, lm.ty * TILE - 56, '#ff9a3c', 60, 220, 4.4, 1.1);
    sfx.beacon();
    toast(`🔥 The ${found.beacon.name} blazes! (${state.beacons.filter((b) => b.lit).length}/3)`, 4.5);
    questEvent('beacon', 'beacon');
    saveGame();
  }
}

// ---------------------------------------------------------------- update
function updatePlayer(dt) {
  const p = state.player;
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  p.moving = (dx !== 0 || dy !== 0) && !state.dialogue && !state.showMap && !state.showPack;
  const sprint = keys.has('shift') && !p.mounted;
  let speed = p.mounted ? 452 : sprint ? 292 : 208;
  if (p.dashT > 0) speed = 760;
  if (p.moving) {
    const dashDir = p.dashT > 0;
    tryMove(p, dx * speed * dt, dy * speed * dt);
    p.walkPhase += dt * (p.mounted ? 13 : sprint ? 12.5 : 10);
    if (!mouse.down && !dashDir) p.facing = Math.atan2(dy, dx);
    if (p.mounted && Math.random() < 0.35) {
      state.particles.push({ x: p.x - dx * 26, y: p.y + 16, vx: -dx * 30, vy: -14,
        color: 'rgba(216,201,168,0.8)', size: 3.6, life: 0.5, maxLife: 0.5 });
    }
  }
  // Mouse aim always wins while playing, so clicks land where you point.
  if (!state.dialogue && !state.showMap && !state.showPack) {
    p.facing = Math.atan2(mouse.y - (p.y - state.cam.y) + 14, mouse.x - (p.x - state.cam.x));
  }
  if (mouse.down && state.mode === 'play' && !state.dialogue) swingSword();
  p.swingT = Math.max(0, p.swingT - dt);
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.dashT = Math.max(0, p.dashT - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.castCd = Math.max(0, p.castCd - dt);
  p.mana = Math.min(p.maxMana, p.mana + dt * 4.2);
  p.hp = Math.min(p.maxHp, p.hp + dt * 0.55);      // slow Vale-blessed regen
}

function updateCreatures(dt, t) {
  const p = state.player;
  for (const c of state.creatures) {
    if (c.dead) continue;
    const spec = CREATURE_TYPES[c.type];
    c.hitT = Math.max(0, c.hitT - dt);
    c.atkT = Math.max(0, c.atkT - dt);
    c.slowT = Math.max(0, (c.slowT || 0) - dt);
    const d = dist(p, c);
    const nightBoost = state.night > 0.5 ? 1.25 : 1;   // beasts hunt bolder at night
    if (d < spec.aggro * nightBoost && state.mode === 'play') {
      if (!c.aggro && c.boss) { sfx.roar(); toast('🐉 VEXATHOR, THE ASH WYRM, AWAKENS!', 4); }
      c.aggro = true;
    }
    if (d > spec.aggro * 2.1) c.aggro = false;
    let mx = 0, my = 0;
    const speed = spec.speed * (c.slowT > 0 ? 0.45 : 1);
    if (c.aggro && state.mode === 'play') {
      const a = Math.atan2(p.y - c.y, p.x - c.x);
      c.facing = a;
      const keepAway = c.boss ? 150 : spec.r + 26;
      if (d > keepAway) { mx = Math.cos(a) * speed; my = Math.sin(a) * speed; }
      // Melee bite / claw.
      if (d < spec.r + 44 && c.atkT <= 0) {
        c.atkT = c.boss ? 1.5 : 1.05;
        damagePlayer(spec.dmg * (0.85 + Math.random() * 0.35));
      }
      // The Wyrm breathes fireballs; wraiths hurl frost shards (same system).
      if ((c.boss || c.type === 'wraith') && d > 190 && d < 620 && c.atkT <= 0) {
        c.atkT = c.boss ? 1.7 : 2.3;
        const spread = c.boss ? [-0.16, 0, 0.16] : [0];
        for (const off of spread) {
          const a2 = Math.atan2(p.y - 16 - c.y, p.x - c.x) + off;
          state.projectiles.push({ x: c.x + Math.cos(a2) * (c.r + 14), y: c.y - 30 + Math.sin(a2) * (c.r + 14),
            vx: Math.cos(a2) * (c.boss ? 330 : 300), vy: Math.sin(a2) * (c.boss ? 330 : 300),
            r: c.boss ? 13 : 8, dmg: c.boss ? 20 : 13, friendly: false, life: 2.4 });
        }
        if (c.boss) sfx.fireball();
      }
    } else {
      c.wanderT -= dt;
      if (c.wanderT <= 0) { c.wanderT = 1.6 + Math.random() * 2.6; c.wanderA = Math.random() * Math.PI * 2; }
      mx = Math.cos(c.wanderA) * speed * 0.32;
      my = Math.sin(c.wanderA) * speed * 0.32;
      c.facing = c.wanderA;
    }
    if (mx || my) tryMove(c, mx * dt, my * dt);
    void t;
  }
}

function updateProjectiles(dt) {
  const p = state.player;
  for (const pr of state.projectiles) {
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
    state.particles.push({ x: pr.x, y: pr.y, vx: -pr.vx * 0.08, vy: -pr.vy * 0.08 - 18,
      color: pr.friendly ? '#ffb35e' : '#ff8a5e', size: 3.2, life: 0.34, maxLife: 0.34 });
    if (pr.friendly) {
      for (const c of state.creatures) {
        if (c.dead) continue;
        if (Math.hypot(c.x - pr.x, c.y - 12 - pr.y) < c.r + pr.r + 6) {
          pr.life = 0;
          burst(pr.x, pr.y, '#ff9a3c', 22, 170, 4, 0.55);
          sfx.explosion();
          damageCreature(c, pr.dmg, Math.atan2(pr.vy, pr.vx));
          break;
        }
      }
    } else if (state.mode === 'play' && Math.hypot(p.x - pr.x, p.y - 16 - pr.y) < 26 + pr.r) {
      pr.life = 0;
      burst(pr.x, pr.y, '#ff9a3c', 20, 160, 4, 0.5);
      sfx.explosion();
      damagePlayer(pr.dmg);
    }
  }
  state.projectiles = state.projectiles.filter((pr) => pr.life > 0);
}

function updateWorld(dt) {
  // Day/night: a full cycle every 6 minutes; night deepens then lifts.
  state.dayT = (state.dayT + dt / 360) % 1;
  const sun = Math.sin(state.dayT * Math.PI * 2 - Math.PI / 2);   // -1 midnight .. 1 noon
  state.night = Math.max(0, Math.min(1, (0.12 - sun) / 0.55));
  state.clockLabel = sun > 0.55 ? '☀ Midday' : sun > 0.12 ? '🌤 Afternoon'
    : sun > -0.12 ? '🌇 Dusk' : sun > -0.6 ? '🌙 Night' : '🌌 Deep Night';
  // Weather follows the biome under the player's feet, changing slowly.
  state.weatherT -= dt;
  const biome = biomeAt(world, Math.floor(state.player.x / TILE), Math.floor(state.player.y / TILE));
  if (state.weatherT <= 0) {
    state.weatherT = 26 + Math.random() * 30;
    state.weather = biome === 'snow' ? 'snow' : biome === 'lava' || biome === 'rock' ? 'embers'
      : biome === 'swamp' || biome === 'forest' ? (Math.random() < 0.6 ? 'rain' : 'clear')
      : Math.random() < 0.22 ? 'rain' : 'clear';
  }
  if (biome === 'snow' && state.weather === 'rain') state.weather = 'snow';
  // Zone name: nearest landmark wins, else the biome.
  let zone = null, bestD = 15 * TILE;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(state.player.x - lm.tx * TILE, state.player.y - lm.ty * TILE);
    if (d < bestD) { bestD = d; zone = lm; }
    if (d < 9 * TILE && !state.discovered.has(lm.id)) {
      state.discovered.add(lm.id);
      toast(`🗺 Discovered: ${lm.icon} ${lm.name}!  (${state.discovered.size}/${LANDMARKS.length})`, 4.2);
      sfx.pickup(); gainXp(25); saveGame();
    }
  }
  const names = { water: 'Mirror Lake', sand: 'Gilded Dunes', meadow: 'Emberfall Meadow',
    forest: 'Whisperwood', swamp: 'Mire of Sorrows', snow: 'Frostmere Reach',
    rock: 'Ashen Peaks', lava: 'The Wyrm Scar' };
  state.zoneName = zone ? zone.name : names[biome];
  // Chapter III completes on arrival at the bazaar.
  const q = state.quest;
  if (q && q.kind === 'reach') {
    const lm = landmarkById(q.target);
    if (Math.hypot(state.player.x - lm.tx * TILE, state.player.y - lm.ty * TILE) < 6 * TILE) {
      toast('📦 Parcel delivered to the Dune Bazaar!');
      questEvent('reach', q.target);
    }
  }
}

function update(dt, t) {
  if (state.mode === 'title') {
    // Slow aerial drift over the Vale behind the title.
    const cx = WORLD_PX_W / 2 + Math.cos(t * 0.045) * 1500;
    const cy = WORLD_PX_H / 2 + Math.sin(t * 0.037) * 1300;
    state.cam.x = Math.max(0, Math.min(WORLD_PX_W - VIEW_W, cx - VIEW_W / 2));
    state.cam.y = Math.max(0, Math.min(WORLD_PX_H - VIEW_H, cy - VIEW_H / 2));
    updateWorld(dt);
    return;
  }
  if (state.mode === 'play') {
    state.playSeconds += dt;
    const mins = Math.floor(state.playSeconds / 60);
    state.playLabel = `${mins}:${String(Math.floor(state.playSeconds % 60)).padStart(2, '0')}`;
    if (!state.showMap && !state.showPack) {
      updatePlayer(dt);
      updateCreatures(dt, t);
      updateProjectiles(dt);
    }
    updateWorld(dt);
    computeObjective();
    const near = state.dialogue ? null : nearestInteractable();
    state.prompt = near ? near.label : '';
    state.toastT = Math.max(0, state.toastT - dt);
  }
  // Camera follows with a soft lag; particles/floaters always animate.
  const p = state.player;
  const tx = Math.max(0, Math.min(WORLD_PX_W - VIEW_W, p.x - VIEW_W / 2));
  const ty = Math.max(0, Math.min(WORLD_PX_H - VIEW_H, p.y - VIEW_H / 2));
  state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 6);
  state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 6);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 130 * dt; pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) { f.y -= 42 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

// ---------------------------------------------------------------- render
function render(t) {
  const cam = state.cam;
  drawTerrain(ctx, state.terrain, cam);
  // Y-sorted world drawing so trees, houses and heroes overlap naturally.
  const drawables = [];
  for (const b of buildings) drawables.push({ y: b.y + b.h / 2, fn: () => drawBuilding(ctx, b, cam, state.night) });
  for (const lm of LANDMARKS) drawables.push({ y: lm.ty * TILE + 30, fn: () => drawLandmark(ctx, lm, cam, t, state.beacons) });
  for (const prop of props) {
    if (prop.x > cam.x - 70 && prop.x < cam.x + VIEW_W + 70 && prop.y > cam.y - 90 && prop.y < cam.y + VIEW_H + 90) {
      drawables.push({ y: prop.y, fn: () => drawProp(ctx, prop, cam, t) });
    }
  }
  for (const herb of herbs) if (!herb.taken) drawables.push({ y: herb.y, fn: () => drawHerb(ctx, herb, cam, t) });
  for (const npc of state.npcs) {
    const q = state.quest;
    drawables.push({ y: npc.y, fn: () => drawNpc(ctx, npc, cam, t, !!(q && q.giver === npc.name)) });
  }
  for (const c of state.creatures) if (!c.dead) drawables.push({ y: c.y, fn: () => drawCreature(ctx, c, cam, t) });
  if (state.mode !== 'title') drawables.push({ y: state.player.y, fn: () => drawPlayer(ctx, state.player, cam, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  if (state.mode === 'play' && state.objective && !state.showMap) {
    drawRoute(ctx, state.player, state.objective, cam, t);
  }
  drawProjectiles(ctx, state.projectiles, cam, t);
  drawParticles(ctx, state.particles, cam);
  drawAtmosphere(ctx, state, t);
  if (state.mode === 'title') { drawTitle(ctx, state, t); return; }
  drawHud(ctx, state, t);
  drawDialogue(ctx, state);
  if (state.showPack) drawInventory(ctx, state);
  if (state.showMap) drawWorldMap(ctx, state, t);
  if (state.mode === 'dead' || state.mode === 'won') drawEndScreen(ctx, state, t);
}

// ------------------------------------------------- screenshot staging
// ?shot=cover|map|boss|pack|title stages a real, playable moment of the
// game (same code paths a player reaches) so screenshots show true play.
function stageShot() {
  const p = state.player;
  state.mode = 'play';
  if (SHOT === 'cover') {
    // Riding out of Emberfall at golden hour, quest route ahead, wolves near.
    p.x = (village.tx + 7) * TILE; p.y = (village.ty + 3) * TILE;
    p.mounted = true; p.facing = -0.5; p.level = 4; p.gold = 186; p.potions = 4; p.blade = 2; p.swordDmg = 28;
    p.maxHp = 168; p.hp = 151; p.maxMana = 84; p.mana = 71; p.xp = 64; p.xpNext = 210;
    state.questIndex = 1; state.questProgress = 2; state.kills = 9;
    state.discovered = new Set(['village', 'grove', 'tower']);
    state.dayT = 0.62; state.weather = 'clear';
    // Bring two wolves into frame, mid-chase.
    const wolves = state.creatures.filter((c) => c.type === 'wolf');
    wolves[0].x = p.x + 330; wolves[0].y = p.y - 150; wolves[0].aggro = true; wolves[0].hp = 24;
    wolves[1].x = p.x + 430; wolves[1].y = p.y + 60; wolves[1].aggro = true;
    toast('🐎 Riding Bramble — Ash Wolves on the Whisperwood road!', 99);
  } else if (SHOT === 'map') {
    p.x = (village.tx + 4) * TILE; p.y = (village.ty + 2) * TILE;
    p.level = 5; p.gold = 240;
    state.questIndex = 2; state.questProgress = 0;
    state.discovered = new Set(['village', 'grove', 'tower', 'port', 'frost']);
    state.beacons[0].lit = true;
    state.showMap = true; state.dayT = 0.4;
  } else if (SHOT === 'boss') {
    const roost = landmarkById('roost');
    p.x = (roost.tx - 2) * TILE; p.y = (roost.ty + 7) * TILE;
    p.facing = -0.45; p.level = 9; p.gold = 612; p.potions = 5; p.blade = 5; p.swordDmg = 46;
    p.maxHp = 248; p.hp = 196; p.maxMana = 124; p.mana = 88; p.xp = 150; p.xpNext = 460;
    state.questIndex = 4; state.questProgress = 0; state.kills = 47;
    state.discovered = new Set(LANDMARKS.map((l) => l.id));
    state.beacons.forEach((b) => { b.lit = true; });
    const boss = state.creatures.find((c) => c.boss);
    boss.x = p.x + 255; boss.y = p.y - 175; boss.aggro = true; boss.hp = 618; boss.facing = Math.PI;
    state.dayT = 0.66; state.weather = 'embers';
    // A fireball already in flight toward the Wyrm.
    state.projectiles.push({ x: p.x + 150, y: p.y - 86, vx: 540, vy: -150, r: 9, dmg: 71, friendly: true, life: 1 });
    toast('🐉 Vexathor breathes ash — dash (SPACE) through the flames!', 99);
  } else if (SHOT === 'pack') {
    // Dialogue with Elder Mira in the village, pack stats behind the quest.
    p.x = (village.tx - 1) * TILE; p.y = (village.ty + 2) * TILE;
    p.facing = -1.2; p.level = 3; p.gold = 132; p.potions = 4; p.herbs = 5; p.blade = 1;
    state.questIndex = 1; state.questProgress = 1; state.kills = 6;
    state.discovered = new Set(['village', 'grove']);
    state.dayT = 0.36; state.weather = 'clear';
    const mira = state.npcs[0];
    state.dialogue = { npc: mira, index: 0, lines: [
      'Five Sunpetals, still warm from the meadow. The sick will sleep tonight, thanks to you.',
      'Now the wolves, wanderer. Captain Rho waits by the well — the Whisperwood road must open.'] };
    state.toast = '';
  } else if (SHOT === 'title') {
    state.mode = 'title';
    state.dayT = 0.58;
  }
  computeObjective();
  state.cam.x = Math.max(0, Math.min(WORLD_PX_W - VIEW_W, p.x - VIEW_W / 2));
  state.cam.y = Math.max(0, Math.min(WORLD_PX_H - VIEW_H, p.y - VIEW_H / 2));
  updateWorld(0.016);
  if (SHOT === 'boss') state.weather = 'embers';
  if (SHOT === 'cover') { state.dayT = 0.62; updateWorld(0.001); }
}
if (SHOT) stageShot();

// Debug / play-test handle (also handy for curious players in devtools).
window.__auralis = { state, startGame, interact, swingSword, castFireball, toggleMount, QUESTS, LANDMARKS };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  // In shot mode the scene stays staged (creatures still breathe via t).
  if (!SHOT) update(dt, t);
  else {
    state.toastT = 99;
    for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
    state.particles = state.particles.filter((pt) => pt.life > 0);
  }
  render(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
