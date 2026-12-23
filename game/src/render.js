// render.js — all drawing for Auralis: terrain, settlements, creatures,
// weather, day/night light, HUD, minimap, world map, title and panels.
import { TILE, WORLD_W, WORLD_H, WORLD_PX_W, WORLD_PX_H, BIOMES, LANDMARKS, ROADS, landmarkById, biomeAt } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(12,16,30,${alpha})`;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.55)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#f3ead2', align = 'left', weight = 'normal') {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// Pre-render the whole terrain once to an offscreen canvas (220x220 tiles
// at 8px each), then blit the visible window scaled up — fast and crisp.
export function buildTerrainCanvas(world) {
  const S = 8;
  const c = document.createElement('canvas');
  c.width = WORLD_W * S; c.height = WORLD_H * S;
  const g = c.getContext('2d');
  for (let ty = 0; ty < WORLD_H; ty++) {
    for (let tx = 0; tx < WORLD_W; tx++) {
      const biome = biomeAt(world, tx, ty);
      const colors = BIOMES[biome].colors;
      const pick = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
      g.fillStyle = colors[pick % colors.length];
      g.fillRect(tx * S, ty * S, S, S);
      if (biome === 'water' && pick % 7 === 0) {
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(tx * S + 1, ty * S + 3, 5, 1);
      }
      if (biome === 'lava' && pick % 5 === 0) {
        g.fillStyle = '#e86a2a';
        g.fillRect(tx * S + 2, ty * S + 2, 3, 2);
      }
    }
  }
  // Roads: pale packed-earth lines between settlements.
  g.strokeStyle = 'rgba(216,190,140,0.85)';
  g.lineWidth = 3; g.lineCap = 'round';
  for (const [a, b] of ROADS) {
    const A = landmarkById(a), B = landmarkById(b);
    g.beginPath();
    g.moveTo(A.tx * S, A.ty * S);
    g.quadraticCurveTo((A.tx + B.tx) / 2 * S + 24, (A.ty + B.ty) / 2 * S - 18, B.tx * S, B.ty * S);
    g.stroke();
  }
  return c;
}

export function drawTerrain(ctx, terrain, cam) {
  const S = 8, scale = TILE / S;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(terrain, cam.x / scale, cam.y / scale, VIEW_W / scale, VIEW_H / scale, 0, 0, VIEW_W, VIEW_H);
}

function drawTree(ctx, x, y, s, trunk, leaf, leaf2) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 4 * s, 15 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = trunk; ctx.fillRect(x - 3 * s, y - 12 * s, 6 * s, 16 * s);
  ctx.fillStyle = leaf;
  ctx.beginPath(); ctx.arc(x, y - 26 * s, 17 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = leaf2;
  ctx.beginPath(); ctx.arc(x - 9 * s, y - 18 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 10 * s, y - 20 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
}
function drawPine(ctx, x, y, s, snowy) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 4 * s, 13 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5c4033'; ctx.fillRect(x - 3 * s, y - 8 * s, 6 * s, 12 * s);
  const greens = snowy ? ['#2e5d4b', '#386c57', '#427a63'] : ['#24512e', '#2c6138', '#357043'];
  for (let i = 0; i < 3; i++) {
    const w = (20 - i * 5) * s, top = y - (16 + i * 13) * s;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top + 16 * s); ctx.lineTo(x + w / 2, top + 16 * s); ctx.lineTo(x, top);
    ctx.closePath(); ctx.fill();
    if (snowy) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x, top + 3 * s, 4 * s, 0, Math.PI * 2); ctx.fill(); }
  }
}

export function drawProp(ctx, p, cam, t) {
  const x = p.x - cam.x, y = p.y - cam.y;
  if (x < -60 || y < -80 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
  const sway = Math.sin(t * 1.4 + p.seed * 9) * 1.2;
  switch (p.kind) {
    case 'pine': drawPine(ctx, x + sway * 0.4, y, p.s, false); break;
    case 'snowpine': drawPine(ctx, x, y, p.s, true); break;
    case 'oak': drawTree(ctx, x + sway * 0.4, y, p.s, '#6b4a2f', '#4d8f3a', '#5da347'); break;
    case 'palm': drawTree(ctx, x, y, p.s * 0.9, '#8a6b42', '#3f9e57', '#54b56c'); break;
    case 'flowers': {
      const cols = ['#e86a9a', '#f2d24b', '#ffffff', '#b565d8'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = cols[(i + Math.floor(p.seed * 10)) % 4];
        ctx.beginPath(); ctx.arc(x + Math.sin(p.seed * 40 + i * 2.4) * 9, y + Math.cos(p.seed * 31 + i * 1.9) * 6, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'cactus':
      ctx.fillStyle = '#3e7d4e';
      roundRect(ctx, x - 4, y - 26 * p.s, 8, 28 * p.s, 4); ctx.fill();
      roundRect(ctx, x - 13, y - 20 * p.s, 6, 12 * p.s, 3); ctx.fill();
      roundRect(ctx, x + 7, y - 16 * p.s, 6, 10 * p.s, 3); ctx.fill();
      break;
    case 'reeds':
      ctx.strokeStyle = '#7a9a52'; ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * 4, y);
        ctx.quadraticCurveTo(x + i * 4 + sway, y - 14, x + i * 5 + sway * 1.6, y - 24 * p.s); ctx.stroke();
      }
      break;
    case 'boulder':
      ctx.fillStyle = '#7d766b';
      ctx.beginPath(); ctx.ellipse(x, y - 6 * p.s, 14 * p.s, 10 * p.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#948c7f';
      ctx.beginPath(); ctx.ellipse(x - 4 * p.s, y - 10 * p.s, 8 * p.s, 6 * p.s, 0, 0, Math.PI * 2); ctx.fill();
      break;
  }
}

export function drawBuilding(ctx, b, cam, night) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x < -120 || y < -120 || x > VIEW_W + 120 || y > VIEW_H + 120) return;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + b.h / 2, b.w * 0.62, 10, 0, 0, Math.PI * 2); ctx.fill();
  if (b.tent) {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(x - b.w / 2, y + b.h / 2); ctx.lineTo(x + b.w / 2, y + b.h / 2); ctx.lineTo(x, y - b.h / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = b.roof;
    ctx.beginPath(); ctx.moveTo(x - b.w / 4, y); ctx.lineTo(x + b.w / 4, y); ctx.lineTo(x, y - b.h / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3626'; ctx.fillRect(x - 6, y + b.h / 2 - 18, 12, 18);
    return;
  }
  ctx.fillStyle = '#e6d7b8'; ctx.fillRect(x - b.w / 2, y - b.h / 2, b.w, b.h);
  ctx.fillStyle = '#c9b48c'; ctx.fillRect(x - b.w / 2, y + b.h / 2 - 6, b.w, 6);
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x - b.w / 2 - 6, y - b.h / 2 + 4); ctx.lineTo(x + b.w / 2 + 6, y - b.h / 2 + 4);
  ctx.lineTo(x, y - b.h / 2 - b.h * 0.62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(x, y - b.h / 2 - b.h * 0.62); ctx.lineTo(x + b.w / 2 + 6, y - b.h / 2 + 4); ctx.lineTo(x, y - b.h / 2 + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5c4033'; ctx.fillRect(x - 7, y + b.h / 2 - 24, 14, 24);
  const win = night > 0.35 ? '#ffd76a' : '#9fc4e8';
  ctx.fillStyle = win;
  ctx.fillRect(x - b.w / 2 + 8, y - 4, 10, 12);
  ctx.fillRect(x + b.w / 2 - 18, y - 4, 10, 12);
  if (night > 0.35) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 70);
    glow.addColorStop(0, 'rgba(255,200,90,0.20)'); glow.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 70, 0, Math.PI * 2); ctx.fill();
  }
}

// Big signature structures so each landmark reads at a glance.
export function drawLandmark(ctx, lm, cam, t, beacons) {
  const x = lm.tx * TILE - cam.x, y = lm.ty * TILE - cam.y;
  if (x < -220 || y < -260 || x > VIEW_W + 220 || y > VIEW_H + 220) return;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 26, 52, 13, 0, 0, Math.PI * 2); ctx.fill();
  if (lm.kind === 'tower' || lm.kind === 'hold') {
    ctx.fillStyle = lm.kind === 'hold' ? '#b9c9d9' : '#d9cdb4';
    ctx.fillRect(x - 26, y - 118, 52, 144);
    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(x + 8, y - 118, 18, 144);
    ctx.fillStyle = lm.kind === 'hold' ? '#5b7fa6' : '#a44a3a';
    ctx.beginPath(); ctx.moveTo(x - 34, y - 114); ctx.lineTo(x + 34, y - 114); ctx.lineTo(x, y - 168); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a'; ctx.fillRect(x - 7, y - 96, 14, 20);
    ctx.fillStyle = '#5c4033'; ctx.fillRect(x - 10, y - 2, 20, 28);
    // Banner
    ctx.fillStyle = '#b03a2e';
    ctx.beginPath(); ctx.moveTo(x, y - 168); ctx.lineTo(x + 26 + Math.sin(t * 3) * 3, y - 160); ctx.lineTo(x, y - 152); ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'shrine') {
    ctx.fillStyle = '#9aa5a0';
    for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * 26 - 6, y - 64 + Math.abs(i) * 10, 12, 88 - Math.abs(i) * 10);
    ctx.fillStyle = '#7e8a85'; ctx.fillRect(x - 66, y - 78, 132, 14);
    const pulse = 0.6 + Math.sin(t * 2.4) * 0.4;
    ctx.fillStyle = `rgba(120,230,220,${0.75 * pulse})`;
    ctx.beginPath(); ctx.arc(x, y - 34, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eafffb'; ctx.beginPath(); ctx.arc(x, y - 34, 6, 0, Math.PI * 2); ctx.fill();
  } else if (lm.kind === 'roost') {
    ctx.fillStyle = '#3a2c2e';
    ctx.beginPath(); ctx.moveTo(x - 90, y + 30); ctx.lineTo(x - 30, y - 96); ctx.lineTo(x + 6, y - 40);
    ctx.lineTo(x + 44, y - 110); ctx.lineTo(x + 96, y + 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e86a2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 30, y - 96); ctx.lineTo(x - 8, y - 20); ctx.lineTo(x + 16, y + 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 44, y - 110); ctx.lineTo(x + 30, y - 30); ctx.stroke();
  } else if (lm.kind === 'grove') {
    drawTree(ctx, x, y, 3.4, '#5c4033', '#3d7d33', '#4d9440');
    ctx.fillStyle = 'rgba(180,255,170,0.8)';
    for (let i = 0; i < 8; i++) {
      const a = t * 0.7 + i * 0.79;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 62, y - 70 + Math.sin(a * 1.7) * 26, 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (lm.kind === 'port') {
    ctx.fillStyle = '#8a6b42'; ctx.fillRect(x - 70, y + 18, 150, 12);
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 64 + i * 26, y + 28, 6, 18);
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath(); ctx.moveTo(x + 6, y + 44); ctx.lineTo(x + 86, y + 44); ctx.lineTo(x + 70, y + 62); ctx.lineTo(x + 20, y + 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3ead2';
    ctx.beginPath(); ctx.moveTo(x + 46, y + 42); ctx.lineTo(x + 46, y - 34); ctx.lineTo(x + 76, y + 40); ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'village') {
    // Well + notice board at the village heart.
    ctx.fillStyle = '#9a938a'; ctx.beginPath(); ctx.ellipse(x, y + 8, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e6fb7'; ctx.beginPath(); ctx.ellipse(x, y + 6, 17, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 24, y - 34, 5, 34); ctx.fillRect(x + 19, y - 34, 5, 34);
    ctx.fillStyle = '#a44a3a';
    ctx.beginPath(); ctx.moveTo(x - 30, y - 32); ctx.lineTo(x + 30, y - 32); ctx.lineTo(x, y - 52); ctx.closePath(); ctx.fill();
  }
  // Sky-beacon flame where one stands.
  const beacon = beacons && beacons.find((b) => b.landmark === lm.id);
  if (beacon) {
    const bx = x + 64, by = y + 10;
    ctx.fillStyle = '#6e6257'; ctx.fillRect(bx - 9, by - 44, 18, 48);
    ctx.fillStyle = '#8a7d6b'; ctx.fillRect(bx - 14, by - 52, 28, 10);
    if (beacon.lit) {
      const flick = Math.sin(t * 11) * 3;
      const grad = ctx.createRadialGradient(bx, by - 66, 2, bx, by - 66, 60);
      grad.addColorStop(0, 'rgba(255,220,130,0.95)'); grad.addColorStop(0.4, 'rgba(255,150,50,0.55)'); grad.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(bx, by - 66, 60, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf5e';
      ctx.beginPath(); ctx.moveTo(bx - 9, by - 50); ctx.quadraticCurveTo(bx + flick, by - 92, bx + 9, by - 50); ctx.closePath(); ctx.fill();
    } else {
      text(ctx, 'unlit beacon', bx, by - 66, 13, '#cfd8e8', 'center', 'italic');
    }
  }
  // Name plate
  ctx.font = 'bold 17px Georgia, serif';
  const w = ctx.measureText(lm.name).width + 22;
  panel(ctx, x - w / 2, y + 38, w, 26, 0.62);
  text(ctx, `${lm.icon} ${lm.name}`, x, y + 52, 16, '#ffe9b0', 'center', 'bold');
}

function drawFigure(ctx, x, y, color, facing, walkPhase, scale = 1, hair = '#3a2a1c') {
  const bob = Math.abs(Math.sin(walkPhase)) * 2.4 * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 14 * scale, 13 * scale, 5 * scale, 0, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.strokeStyle = '#3d3a4a'; ctx.lineWidth = 5 * scale; ctx.lineCap = 'round';
  const stride = Math.sin(walkPhase) * 8 * scale;
  ctx.beginPath(); ctx.moveTo(x, y + 2 * scale); ctx.lineTo(x + stride, y + 14 * scale); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 2 * scale); ctx.lineTo(x - stride, y + 14 * scale); ctx.stroke();
  // cloak / body
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 10 * scale, y + 8 * scale - bob);
  ctx.quadraticCurveTo(x - 12 * scale, y - 16 * scale - bob, x, y - 20 * scale - bob);
  ctx.quadraticCurveTo(x + 12 * scale, y - 16 * scale - bob, x + 10 * scale, y + 8 * scale - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillRect(x - 10 * scale, y - 4 * scale - bob, 20 * scale, 3 * scale);
  // head + hair
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(x, y - 27 * scale - bob, 8.5 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(x, y - 30 * scale - bob, 8.5 * scale, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  // eyes toward facing
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(x + Math.cos(facing) * 3.4 * scale - 2.6 * scale, y - 26 * scale - bob, 1.3 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + Math.cos(facing) * 3.4 * scale + 2.6 * scale, y - 26 * scale - bob, 1.3 * scale, 0, Math.PI * 2); ctx.fill();
}

export function drawPlayer(ctx, p, cam, t) {
  const x = p.x - cam.x, y = p.y - cam.y;
  if (p.mounted) {
    // Bramble the horse, drawn under the rider.
    const dir = Math.cos(p.facing) >= 0 ? 1 : -1;
    const trot = Math.sin(p.walkPhase * 1.6) * 4;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y + 20, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c4033'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const [lx, ph] of [[-20, 0], [-12, Math.PI], [16, Math.PI], [24, 0]]) {
      ctx.beginPath(); ctx.moveTo(x + lx * dir, y + 8);
      ctx.lineTo(x + (lx + Math.sin(p.walkPhase * 1.6 + ph) * 7) * dir, y + 24); ctx.stroke();
    }
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.ellipse(x, y, 32, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 34 * dir, y - 14 + trot * 0.3, 13, 8, dir * -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath(); ctx.ellipse(x + 24 * dir, y - 16, 12, 6, dir * -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 30 * dir, y - 6); ctx.quadraticCurveTo(x - 42 * dir, y + 8, x - 38 * dir, y + 22); ctx.stroke();
    ctx.fillStyle = '#b03a2e'; ctx.fillRect(x - 13, y - 13, 26, 10);   // saddle blanket
    drawFigure(ctx, x, y - 22, '#2e6b8a', p.facing, 0, 1.05);
  } else {
    drawFigure(ctx, x, y, '#2e6b8a', p.facing, p.walkPhase, 1.12);
  }
  // Sword: swings in an arc, rests at the side otherwise.
  const sy = y - (p.mounted ? 34 : 12);
  let ang = p.facing + 0.7;
  if (p.swingT > 0) {
    const k = 1 - p.swingT / 0.22;
    ang = p.facing - 1.5 + k * 3.0;
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, sy, 44, p.facing - 1.5, ang); ctx.stroke();
  }
  ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * 12, sy + Math.sin(ang) * 12);
  ctx.lineTo(x + Math.cos(ang) * 40, sy + Math.sin(ang) * 40); ctx.stroke();
  ctx.strokeStyle = '#8a6b42'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * 6, sy + Math.sin(ang) * 6);
  ctx.lineTo(x + Math.cos(ang) * 14, sy + Math.sin(ang) * 14); ctx.stroke();
  if (p.hurtT > 0) {
    ctx.strokeStyle = 'rgba(255,80,60,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y - 12, 26, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawNpc(ctx, npc, cam, t, isQuestGiver) {
  const x = npc.x - cam.x, y = npc.y - cam.y;
  if (x < -60 || y < -90 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
  drawFigure(ctx, x, y, npc.color, Math.PI / 2, Math.sin(t * 1.2 + npc.x) * 0.15, 1.05, npc.hair || '#2c2c34');
  if (isQuestGiver) {
    const bounce = Math.sin(t * 3.4) * 4;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(x, y - 58 + bounce, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6b1e'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '!', x, y - 57 + bounce, 19, '#5c4300', 'center', 'bold');
  }
  text(ctx, npc.name, x, y + 28, 14, '#ffffff', 'center', 'bold');
  text(ctx, npc.role, x, y + 44, 11.5, '#d8e2f2', 'center', 'italic');
}

export function drawCreature(ctx, c, cam, t) {
  const x = c.x - cam.x, y = c.y - cam.y;
  if (x < -160 || y < -180 || x > VIEW_W + 160 || y > VIEW_H + 160) return;
  const flash = c.hitT > 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + c.r * 0.8, c.r * 1.05, c.r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  if (c.type === 'wolf') {
    const dir = Math.cos(c.facing || 0) >= 0 ? 1 : -1;
    ctx.fillStyle = flash ? '#ffffff' : '#6b6f78';
    ctx.beginPath(); ctx.ellipse(x, y, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 20 * dir, y - 6, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 26 * dir, y - 4); ctx.lineTo(x + 36 * dir, y - 1); ctx.lineTo(x + 26 * dir, y + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? '#fff' : '#4c5058';
    ctx.beginPath(); ctx.moveTo(x + 14 * dir, y - 12); ctx.lineTo(x + 18 * dir, y - 22); ctx.lineTo(x + 21 * dir, y - 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = flash ? '#fff' : '#565b64'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const run = Math.sin(t * 14 + c.seed * 20) * 6;
    for (const lx of [-13, -6, 9, 15]) {
      ctx.beginPath(); ctx.moveTo(x + lx * dir, y + 7); ctx.lineTo(x + (lx + run * (lx % 2 ? 1 : -1)) * dir, y + 17); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(x - 19 * dir, y - 4); ctx.quadraticCurveTo(x - 30 * dir, y - 12, x - 33 * dir, y - 2); ctx.stroke();
    ctx.fillStyle = '#ffcf3c';
    ctx.beginPath(); ctx.arc(x + 23 * dir, y - 8, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (c.type === 'slime') {
    const squish = 1 + Math.sin(t * 6 + c.seed * 30) * 0.13;
    ctx.fillStyle = flash ? '#ffffff' : 'rgba(87,176,106,0.88)';
    ctx.beginPath(); ctx.ellipse(x, y, 19 * squish, 15 / squish, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(x - 6, y - 6, 7, 4.5, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17351f';
    ctx.beginPath(); ctx.arc(x - 6, y - 1, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y - 1, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (c.type === 'bandit' || c.type === 'wraith') {
    const ghost = c.type === 'wraith';
    if (ghost) ctx.globalAlpha = 0.82 + Math.sin(t * 3 + c.seed * 9) * 0.14;
    drawFigure(ctx, x, y, flash ? '#ffffff' : (ghost ? '#a8c8e8' : '#c98a3c'),
      c.facing || 0, t * 7 + c.seed * 20, 1.1, ghost ? '#e8f2fc' : '#222');
    ctx.globalAlpha = 1;
    if (ghost) {
      ctx.fillStyle = '#dff2ff';
      ctx.beginPath(); ctx.arc(x, y - 44 + Math.sin(t * 2.6) * 3, 5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (c.type === 'wyrm') {
    const dir = Math.cos(c.facing || 0) >= 0 ? 1 : -1;
    const flap = Math.sin(t * (c.aggro ? 7 : 2.4)) * 0.55;
    // Wings
    ctx.fillStyle = flash ? '#ffffff' : '#7e2a22';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 18);
      ctx.quadraticCurveTo(x + s * 88, y - 78 - flap * 44, x + s * 128, y - 30 - flap * 60);
      ctx.quadraticCurveTo(x + s * 82, y - 6, x + s * 44, y + 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : 'rgba(232,106,42,0.5)';
      ctx.beginPath();
      ctx.moveTo(x + s * 10, y - 14);
      ctx.quadraticCurveTo(x + s * 70, y - 58 - flap * 36, x + s * 104, y - 26 - flap * 48);
      ctx.quadraticCurveTo(x + s * 64, y + 2, x + s * 34, y + 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#ffffff' : '#7e2a22';
    }
    // Serpent body + tail
    ctx.strokeStyle = flash ? '#ffffff' : '#b03a2e'; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 30 * dir, y + 8);
    ctx.quadraticCurveTo(x - 86 * dir, y + 26 + Math.sin(t * 3) * 8, x - 122 * dir, y - 6 + Math.sin(t * 3.6) * 12);
    ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : '#b03a2e';
    ctx.beginPath(); ctx.ellipse(x, y, 46, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath(); ctx.ellipse(x + 8 * dir, y + 12, 30, 15, 0, 0, Math.PI); ctx.fill();
    // Neck + head
    ctx.strokeStyle = flash ? '#ffffff' : '#b03a2e'; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.moveTo(x + 30 * dir, y - 12);
    ctx.quadraticCurveTo(x + 58 * dir, y - 44, x + 74 * dir, y - 52); ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : '#c04434';
    ctx.beginPath(); ctx.ellipse(x + 88 * dir, y - 54, 24, 15, dir * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 100 * dir, y - 48); ctx.lineTo(x + 124 * dir, y - 42); ctx.lineTo(x + 100 * dir, y - 36); ctx.closePath(); ctx.fill();
    // Horns + glowing eye + teeth
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 76 * dir, y - 66); ctx.quadraticCurveTo(x + 62 * dir, y - 88, x + 48 * dir, y - 90); ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(x + 92 * dir, y - 58, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (102 + i * 6) * dir, y - 40); ctx.lineTo(x + (105 + i * 6) * dir, y - 32); ctx.lineTo(x + (108 + i * 6) * dir, y - 40);
      ctx.closePath(); ctx.fill();
    }
    if (c.aggro) {
      const glow = ctx.createRadialGradient(x + 112 * dir, y - 44, 2, x + 112 * dir, y - 44, 34);
      glow.addColorStop(0, 'rgba(255,190,80,0.9)'); glow.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + 112 * dir, y - 44, 34, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Health bar for wounded creatures (boss gets the big bar in the HUD).
  if (!c.boss && c.hp < c.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - 22, y - c.r - 24, 44, 6);
    ctx.fillStyle = '#e8574a'; ctx.fillRect(x - 21, y - c.r - 23, 42 * Math.max(0, c.hp / c.maxHp), 4);
  }
}

export function drawHerb(ctx, herb, cam, t) {
  const x = herb.x - cam.x, y = herb.y - cam.y;
  if (x < -40 || y < -40 || x > VIEW_W + 40 || y > VIEW_H + 40) return;
  const pulse = 0.7 + Math.sin(t * 3.2 + herb.x) * 0.3;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
  glow.addColorStop(0, `rgba(255,220,110,${0.8 * pulse})`); glow.addColorStop(1, 'rgba(255,210,90,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f7d3a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x, y + 10); ctx.lineTo(x, y - 6); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t * 0.4;
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 7, y - 9 + Math.sin(a) * 7, 5, 3, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(x, y - 9, 3.6, 0, Math.PI * 2); ctx.fill();
}

// Gold dotted route from the player to the current objective.
export function drawRoute(ctx, from, to, cam, t) {
  const steps = Math.max(2, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 46));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const bend = Math.sin(k * Math.PI) * 60;
    const x = from.x + (to.x - from.x) * k - cam.x;
    const y = from.y + (to.y - from.y) * k - bend - cam.y;
    if (x < -20 || y < -20 || x > VIEW_W + 20 || y > VIEW_H + 20) continue;
    const pulse = 0.55 + 0.45 * Math.sin(t * 4 - i * 0.7);
    ctx.fillStyle = `rgba(255,215,106,${pulse})`;
    ctx.beginPath(); ctx.arc(x, y, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,0,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const ox = to.x - cam.x, oy = to.y - cam.y;
  if (ox > -40 && oy > -90 && ox < VIEW_W + 40 && oy < VIEW_H + 40) {
    const bounce = Math.sin(t * 3.6) * 5;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.moveTo(ox, oy - 66 + bounce); ctx.lineTo(ox - 12, oy - 92 + bounce); ctx.lineTo(ox + 12, oy - 92 + bounce); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6b1e'; ctx.lineWidth = 2; ctx.stroke();
  }
}

export function drawParticles(ctx, particles, cam) {
  for (const p of particles) {
    const x = p.x - cam.x, y = p.y - cam.y;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawProjectiles(ctx, projectiles, cam, t) {
  for (const pr of projectiles) {
    const x = pr.x - cam.x, y = pr.y - cam.y;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, pr.r * 2.6);
    grad.addColorStop(0, pr.friendly ? 'rgba(255,240,190,1)' : 'rgba(255,200,140,1)');
    grad.addColorStop(0.45, 'rgba(255,140,50,0.85)');
    grad.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, pr.r * 2.6 + Math.sin(t * 22 + pr.x) * 2, 0, Math.PI * 2); ctx.fill();
  }
}

// Day/night tint + weather + vignette, drawn over the world, under the HUD.
export function drawAtmosphere(ctx, state, t) {
  const { night, weather } = state;
  if (night > 0.02) {
    ctx.fillStyle = `rgba(10,14,44,${night * 0.46})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Stars fade in with the night.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173) % VIEW_W, sy = (i * 97) % 300;
      ctx.globalAlpha = night * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i)));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(170,200,240,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = ((i * 211 + t * 640) % (VIEW_W + 80)) - 40;
      const ry = ((i * 137 + t * 980) % (VIEW_H + 60)) - 30;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,90,120,0.16)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (weather === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 110; i++) {
      const sx = ((i * 181 + Math.sin(t + i) * 22) % VIEW_W + VIEW_W) % VIEW_W;
      const sy = ((i * 113 + t * 66) % (VIEW_H + 20)) - 10;
      ctx.beginPath(); ctx.arc(sx, sy, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  } else if (weather === 'embers') {
    ctx.fillStyle = 'rgba(255,150,60,0.85)';
    for (let i = 0; i < 60; i++) {
      const ex = ((i * 197 + Math.sin(t * 2 + i) * 30) % VIEW_W + VIEW_W) % VIEW_W;
      const ey = VIEW_H - ((i * 89 + t * 88) % (VIEW_H + 20));
      ctx.beginPath(); ctx.arc(ex, ey, 1.8 + (i % 2), 0, Math.PI * 2); ctx.fill();
    }
  }
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(232,197,116,0.6)'; ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, h / 2); ctx.stroke();
  if (label) text(ctx, label, x + w / 2, y + h / 2 + 0.5, 12.5, '#ffffff', 'center', 'bold');
}

export function drawMinimap(ctx, state) {
  const S = 196, x0 = VIEW_W - S - 18, y0 = 18;
  panel(ctx, x0 - 8, y0 - 8, S + 16, S + 44, 0.72);
  ctx.save();
  roundRect(ctx, x0, y0, S, S, 6); ctx.clip();
  ctx.drawImage(state.terrain, x0, y0, S, S);
  // Objective route on the minimap too.
  if (state.objective) {
    ctx.strokeStyle = 'rgba(255,215,106,0.95)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x0 + (state.player.x / WORLD_PX_W) * S, y0 + (state.player.y / WORLD_PX_H) * S);
    ctx.lineTo(x0 + (state.objective.x / WORLD_PX_W) * S, y0 + (state.objective.y / WORLD_PX_H) * S);
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    const lx = x0 + (lm.tx / WORLD_W) * S, ly = y0 + (lm.ty / WORLD_H) * S;
    ctx.fillStyle = state.discovered.has(lm.id) ? '#ffe9b0' : 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of state.beacons) {
    if (!b.lit) continue;
    const lm = landmarkById(b.landmark);
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.arc(x0 + (lm.tx / WORLD_W) * S, y0 + (lm.ty / WORLD_H) * S, 4.6, 0, Math.PI * 2); ctx.fill();
  }
  const px = x0 + (state.player.x / WORLD_PX_W) * S;
  const py = y0 + (state.player.y / WORLD_PX_H) * S;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e6b8a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py);
  ctx.lineTo(px + Math.cos(state.player.facing) * 11, py + Math.sin(state.player.facing) * 11); ctx.stroke();
  ctx.restore();
  text(ctx, `${state.zoneName} · ${state.clockLabel}`, x0 + S / 2, y0 + S + 20, 14.5, '#ffe9b0', 'center', 'bold');
}

export function drawHud(ctx, state, t) {
  const p = state.player;
  // Portrait + vitals, top-left.
  panel(ctx, 16, 16, 330, 104, 0.72);
  ctx.fillStyle = '#2e6b8a';
  ctx.beginPath(); ctx.arc(56, 62, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8c574'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(56, 56, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a1c'; ctx.beginPath(); ctx.arc(56, 50, 15, Math.PI, Math.PI * 2); ctx.fill();
  text(ctx, `Wanderer · Lv ${p.level}`, 98, 36, 18, '#ffe9b0', 'left', 'bold');
  bar(ctx, 98, 50, 228, 17, p.hp / p.maxHp, '#d8483c', `${Math.ceil(p.hp)} / ${p.maxHp} HP`);
  bar(ctx, 98, 72, 228, 13, p.mana / p.maxMana, '#3c78d8', `${Math.floor(p.mana)} MP`);
  bar(ctx, 98, 90, 228, 10, p.xp / p.xpNext, '#b565d8', null);
  text(ctx, `🪙 ${p.gold} gold    🧪 ${p.potions} potions (Q)    ⚔ Blade +${p.blade}`, 30, 140, 16, '#f3ead2', 'left', 'bold');

  // Quest tracker, left under vitals.
  if (state.quest) {
    panel(ctx, 16, 158, 372, 142, 0.72);
    text(ctx, '✦ MAIN QUEST', 32, 180, 13, '#e8c574', 'left', 'bold');
    text(ctx, state.quest.title, 32, 203, 18.5, '#ffffff', 'left', 'bold');
    wrapText(ctx, state.quest.text, 32, 228, 342, 15, '#d8e2f2', 19);
    text(ctx, `Progress: ${Math.min(state.questProgress, state.quest.need)} / ${state.quest.need}` +
      `   ·   Reward ${state.quest.rewardGold}g`, 32, 284, 14.5, '#ffd76a', 'left', 'bold');
    // (panel height grows visually via the text block; keep inside)
  } else if (state.won) {
    panel(ctx, 16, 158, 372, 64, 0.72);
    text(ctx, '✦ The Vale is free. Roam on, hero.', 32, 190, 18, '#ffe9b0', 'left', 'bold');
  }

  drawMinimap(ctx, state);

  // Boss bar.
  const boss = state.creatures.find((c) => c.boss && !c.dead);
  if (boss && boss.aggro) {
    panel(ctx, VIEW_W / 2 - 320, 22, 640, 58, 0.78);
    text(ctx, '🐉 VEXATHOR, THE ASH WYRM', VIEW_W / 2, 42, 20, '#ffb09a', 'center', 'bold');
    bar(ctx, VIEW_W / 2 - 296, 56, 592, 15, boss.hp / boss.maxHp, '#c0392b', `${Math.ceil(boss.hp)} / ${boss.maxHp}`);
  }

  // Ability bar, bottom-center.
  const abilities = [
    ['🖱/J', 'Sword'], ['1', 'Fireball'], ['2', 'Frost Nova'], ['3', 'Heal'],
    ['SPACE', 'Dash'], ['F', p.mounted ? 'Dismount' : 'Ride 🐎'], ['E', 'Talk / Use'], ['M', 'Map'], ['I', 'Pack'],
  ];
  const bw = 104, total = abilities.length * (bw + 6) - 6;
  let ax = VIEW_W / 2 - total / 2;
  for (const [key, label] of abilities) {
    panel(ctx, ax, VIEW_H - 66, bw, 52, 0.72);
    text(ctx, key, ax + bw / 2, VIEW_H - 50, 15, '#ffd76a', 'center', 'bold');
    text(ctx, label, ax + bw / 2, VIEW_H - 29, 13.5, '#f3ead2', 'center');
    ax += bw + 6;
  }
  // Toasts / interaction prompt.
  if (state.toast && state.toastT > 0) {
    ctx.font = 'bold 19px Georgia, serif';
    const w = ctx.measureText(state.toast).width + 44;
    panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 128, w, 40, 0.85);
    text(ctx, state.toast, VIEW_W / 2, VIEW_H - 108, 19, '#ffe9b0', 'center', 'bold');
  }
  if (state.prompt) {
    ctx.font = 'bold 17px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 40;
    panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 176, w, 36, 0.85);
    text(ctx, state.prompt, VIEW_W / 2, VIEW_H - 158, 17, '#ffffff', 'center', 'bold');
  }
  // Floating combat text.
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.str, f.x - state.cam.x, f.y - state.cam.y, f.size || 17, f.color, 'center', 'bold');
  }
  ctx.globalAlpha = 1;
  void t;
}

export function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color);
      line = word; yy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy;
}

export function drawDialogue(ctx, state) {
  const d = state.dialogue;
  if (!d) return;
  panel(ctx, 190, VIEW_H - 252, VIEW_W - 380, 158, 0.92);
  ctx.fillStyle = d.npc.color;
  ctx.beginPath(); ctx.arc(258, VIEW_H - 173, 42, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8c574'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(258, VIEW_H - 182, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2c34'; ctx.beginPath(); ctx.arc(258, VIEW_H - 190, 21, Math.PI, Math.PI * 2); ctx.fill();
  text(ctx, d.npc.name, 322, VIEW_H - 222, 24, '#ffe9b0', 'left', 'bold');
  text(ctx, d.npc.role, 322, VIEW_H - 196, 15, '#b9c9e2', 'left', 'italic');
  wrapText(ctx, `“${d.lines[d.index]}”`, 322, VIEW_H - 162, VIEW_W - 380 - 170, 19, '#f3ead2', 26);
  text(ctx, d.index < d.lines.length - 1 ? 'E / Click ▸ next' : 'E / Click ▸ close', VIEW_W - 230, VIEW_H - 116, 14.5, '#ffd76a', 'right', 'bold');
}

export function drawInventory(ctx, state) {
  const p = state.player;
  ctx.fillStyle = 'rgba(6,8,18,0.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 96, 660, 528, 0.96);
  text(ctx, '🎒 Wanderer’s Pack & Journal', VIEW_W / 2, 140, 30, '#ffe9b0', 'center', 'bold');
  const rows = [
    ['Level', `${p.level}   (${p.xp} / ${p.xpNext} XP)`],
    ['Health / Mana', `${Math.ceil(p.hp)} / ${p.maxHp} HP · ${Math.floor(p.mana)} / ${p.maxMana} MP`],
    ['Gold', `🪙 ${p.gold}`],
    ['Blade of Embers', `+${p.blade} honing (damage ${p.swordDmg}) — press U at a smith, 60g`],
    ['Potions', `🧪 ${p.potions}  (Q drinks, +55 HP)`],
    ['Sunpetal herbs', `🌼 ${p.herbs}`],
    ['Horse', p.mounted ? '🐎 Riding Bramble (F to dismount)' : '🐎 Bramble waits (F to ride, 2.2× speed)'],
    ['Beacons lit', `🔥 ${state.beacons.filter((b) => b.lit).length} / 3`],
    ['Places discovered', `🗺 ${state.discovered.size} / ${LANDMARKS.length}`],
    ['Creatures felled', `⚔ ${state.kills}`],
  ];
  let y = 196;
  for (const [k, v] of rows) {
    text(ctx, k, VIEW_W / 2 - 290, y, 18, '#b9c9e2', 'left', 'bold');
    text(ctx, v, VIEW_W / 2 - 40, y, 18, '#f3ead2');
    y += 38;
  }
  if (state.quest) {
    text(ctx, `Current quest: ${state.quest.title}`, VIEW_W / 2, y + 12, 18, '#ffd76a', 'center', 'bold');
  }
  text(ctx, 'I / Esc — close', VIEW_W / 2, 592, 15, '#b9c9e2', 'center', 'italic');
}

export function drawWorldMap(ctx, state, t) {
  ctx.fillStyle = 'rgba(6,8,18,0.78)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const S = 620, x0 = VIEW_W / 2 - S / 2 - 120, y0 = 62;
  panel(ctx, x0 - 16, y0 - 16, S + 32, S + 32, 0.96);
  ctx.save();
  roundRect(ctx, x0, y0, S, S, 8); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(state.terrain, x0, y0, S, S);
  ctx.imageSmoothingEnabled = true;
  if (state.objective) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.4; ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -t * 26;
    ctx.beginPath();
    ctx.moveTo(x0 + (state.player.x / WORLD_PX_W) * S, y0 + (state.player.y / WORLD_PX_H) * S);
    ctx.quadraticCurveTo(
      x0 + ((state.player.x + state.objective.x) / 2 / WORLD_PX_W) * S,
      y0 + ((state.player.y + state.objective.y) / 2 / WORLD_PX_H) * S - 34,
      x0 + (state.objective.x / WORLD_PX_W) * S, y0 + (state.objective.y / WORLD_PX_H) * S);
    ctx.stroke(); ctx.setLineDash([]);
    const ox = x0 + (state.objective.x / WORLD_PX_W) * S;
    const oy = y0 + (state.objective.y / WORLD_PX_H) * S;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(ox, oy, 10 + Math.sin(t * 4) * 2.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, '★', ox, oy + 1, 17, '#5c4300', 'center', 'bold');
  }
  ctx.restore();
  for (const lm of LANDMARKS) {
    const lx = x0 + (lm.tx / WORLD_W) * S, ly = y0 + (lm.ty / WORLD_H) * S;
    const found = state.discovered.has(lm.id);
    ctx.fillStyle = found ? '#ffe9b0' : 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c4300'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, `${lm.icon} ${found ? lm.name : '???'}`, lx + 11, ly, 16.5, found ? '#ffffff' : '#aab6cc', 'left', 'bold');
  }
  const px = x0 + (state.player.x / WORLD_PX_W) * S;
  const py = y0 + (state.player.y / WORLD_PX_H) * S;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e6b8a'; ctx.lineWidth = 3.4; ctx.stroke();
  text(ctx, 'YOU', px, py - 20, 14, '#ffffff', 'center', 'bold');
  // Legend / journal column.
  const lx = x0 + S + 44;
  text(ctx, '🗺 Map of the Vale', lx, 96, 27, '#ffe9b0', 'left', 'bold');
  const legend = [
    '⌂ Emberfall Village — home', '♜ Sunspire Tower — beacon', '❄ Frostmere Hold — beacon',
    '✦ Sunken Shrine — beacon', '⛺ Dune Bazaar — smith & trade', '⚓ Lantern Port — ferry',
    '🌳 Elder Grove — old magic', '🐉 Ash Wyrm Roost — danger!',
    '', '★ gold route = current quest', 'White dot = you', '',
    'Biomes: meadow, Whisperwood,', 'Gilded Dunes, Frostmere snow,', 'Mire of Sorrows, Mirror Lake,', 'Ashen Peaks, the Wyrm Scar.',
  ];
  let yy = 140;
  for (const line of legend) { text(ctx, line, lx, yy, 16.5, '#e6ecf8'); yy += 27; }
  if (state.quest) {
    text(ctx, state.quest.title, lx, yy + 16, 17, '#ffd76a', 'left', 'bold');
    wrapText(ctx, state.quest.text, lx, yy + 46, 300, 15.5, '#d8e2f2', 21);
  }
  text(ctx, 'M / Esc — close map', VIEW_W / 2, VIEW_H - 26, 15.5, '#b9c9e2', 'center', 'italic');
}

export function drawTitle(ctx, state, t) {
  // The living world scrolls behind the title (camera drifts in main.js).
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(8,12,30,0.52)');
  grad.addColorStop(0.55, 'rgba(8,12,30,0.30)');
  grad.addColorStop(1, 'rgba(8,12,30,0.72)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '✦  A U R A L I S  ✦', VIEW_W / 2, 128, 84, '#ffe9b0', 'center', 'bold');
  text(ctx, '— The Shattered Vale —', VIEW_W / 2, 192, 34, '#f3ead2', 'center', 'italic');
  text(ctx, 'An open-world adventure: 8 landmarks · 8 biomes · 5 quest chapters · one Ash Wyrm',
    VIEW_W / 2, 240, 19.5, '#d8e2f2', 'center');
  panel(ctx, VIEW_W / 2 - 400, 282, 800, 252, 0.82);
  const lines = [
    ['🚶 WASD / Arrows', 'roam freely — no levels, no walls, one wide Vale'],
    ['🖱 Mouse + Click / J', 'aim and swing your blade · 1 Fireball · 2 Frost Nova · 3 Heal'],
    ['🐎 F', 'ride Bramble the horse across the Vale at 2.2× speed'],
    ['💬 E', 'talk to the Vale’s people, light beacons, gather Sunpetals'],
    ['🗺 M · 🎒 I · Q · SPACE', 'world map with gold quest route · pack · potion · dash'],
    ['🐉 Your quest', 'five chapters from herbs to the Ash Wyrm — follow the gold route'],
  ];
  let y = 322;
  for (const [k, v] of lines) {
    text(ctx, k, VIEW_W / 2 - 372, y, 18.5, '#ffd76a', 'left', 'bold');
    text(ctx, v, VIEW_W / 2 - 96, y, 18.5, '#f3ead2');
    y += 38;
  }
  const pulse = 0.72 + Math.sin(t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Press ENTER or click to begin your journey', VIEW_W / 2, 596, 27, '#ffffff', 'center', 'bold');
  ctx.globalAlpha = 1;
  text(ctx, state.hasSave ? 'A saved journey was found — ENTER continues it · N starts anew' :
    'Day turns to night, rain and snow visit the Vale — progress saves in your browser',
    VIEW_W / 2, 640, 16, '#b9c9e2', 'center', 'italic');
}

export function drawEndScreen(ctx, state, t) {
  ctx.fillStyle = state.won ? 'rgba(20,26,10,0.66)' : 'rgba(30,8,8,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.won) {
    text(ctx, '🏆 THE VALE IS FREE 🏆', VIEW_W / 2, 210, 62, '#ffe9b0', 'center', 'bold');
    text(ctx, 'Vexathor, the Ash Wyrm, has fallen. The beacons burn, the roads are safe,',
      VIEW_W / 2, 282, 22, '#f3ead2', 'center');
    text(ctx, 'and Emberfall sings your name, Wanderer.', VIEW_W / 2, 314, 22, '#f3ead2', 'center');
  } else {
    text(ctx, '💀 YOU HAVE FALLEN', VIEW_W / 2, 220, 60, '#ffb09a', 'center', 'bold');
    text(ctx, 'The Vale dims… but Elder Mira’s herbs pull you back from the dark.',
      VIEW_W / 2, 290, 22, '#f3ead2', 'center');
  }
  panel(ctx, VIEW_W / 2 - 300, 356, 600, 168, 0.88);
  const p = state.player;
  const stats = [
    `Level reached: ${p.level}        Gold: 🪙 ${p.gold}`,
    `Creatures felled: ${state.kills}        Beacons lit: ${state.beacons.filter((b) => b.lit).length} / 3`,
    `Places discovered: ${state.discovered.size} / ${LANDMARKS.length}        Time in the Vale: ${state.playLabel}`,
  ];
  let y = 402;
  for (const s of stats) { text(ctx, s, VIEW_W / 2, y, 20, '#f3ead2', 'center'); y += 42; }
  const pulse = 0.72 + Math.sin(t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, state.won ? 'ENTER — keep roaming the free Vale' : 'ENTER — wake in Emberfall Village',
    VIEW_W / 2, 586, 25, '#ffffff', 'center', 'bold');
  ctx.globalAlpha = 1;
}
