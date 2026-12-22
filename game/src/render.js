// render.js — draws the whole game on one canvas: dusk sky and hills,
// the pseudo-3D road with lantern poles and festival stalls, rival
// karts from behind, the player's kart, and the HUD (lap, position,
// item slot, standings tower, minimap, banners, title/finish cards).
//
// Road projection is the classic segment method: each segment knows
// its world height and curve; points are projected relative to a
// camera that follows the player, with curve offsets accumulating
// into the familiar bend. Sprites and karts are drawn back-to-front
// with clipping against the hill crest in front of them.

import {
  W, H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, FOG_DENSITY,
  PLAYER_Z, MAX_SPEED, BOOST_SPEED, TOTAL_LAPS, PAL, ITEMS,
} from './config.js';
import { clamp, lerp, hash01, wrapZ, formatTime, ordinal } from './random.js';
import { rivalPercent } from './karts.js';
import { rouletteIcon } from './items.js';

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * height / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * width / 2);
}

function fogAlpha(distanceFrac) {
  return 1 - Math.exp(-FOG_DENSITY * distanceFrac * distanceFrac);
}

// ---------------------------------------------------------------- sky

function drawSky(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, PAL.skyTop);
  grad.addColorStop(0.45, PAL.skyMid);
  grad.addColorStop(0.78, PAL.skyLow);
  grad.addColorStop(1, PAL.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars fading in overhead.
  ctx.fillStyle = 'rgba(255,246,227,0.85)';
  for (let i = 0; i < 90; i++) {
    const x = hash01(i * 31) * W;
    const y = hash01(i * 47) * H * 0.34;
    const r = hash01(i * 59) > 0.85 ? 2 : 1.2;
    ctx.globalAlpha = 0.25 + hash01(i * 71) * 0.65 * (1 - y / (H * 0.4));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The low sun, with a soft halo, drifting as the road turns.
  const seg = world.track.segmentAt(world.player.distance);
  const sunX = W * 0.68 - seg.curve * 26 + Math.sin(world.time * 0.02) * 8;
  const sunY = H * 0.4;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,217,138,0.85)');
  halo.addColorStop(0.35, 'rgba(242,166,90,0.35)');
  halo.addColorStop(1, 'rgba(242,166,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = PAL.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, 6.29);
  ctx.fill();

  // Two hill ridges with parallax from the player's heading.
  drawRidge(ctx, H * 0.46, 54, PAL.hillFar, world.player.distance * 0.000004, 3.1);
  drawRidge(ctx, H * 0.52, 38, PAL.hillNear, world.player.distance * 0.000011, 5.7);
}

function drawRidge(ctx, baseY, amp, colour, shift, seed) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 32) {
    const t = x / W + shift;
    const y = baseY
      - Math.abs(Math.sin(t * 6.28 + seed)) * amp
      - Math.sin(t * 17.3 + seed * 2) * amp * 0.28;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------- sprites

// A paper lantern on a pole: the circuit's signature dressing.
function drawLantern(ctx, x, y, size, seed, time) {
  const poleH = size * 2.6;
  ctx.strokeStyle = '#2b1d3f';
  ctx.lineWidth = Math.max(1, size * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - poleH);
  ctx.stroke();
  const sway = Math.sin(time * 1.6 + seed * 9) * size * 0.08;
  const lx = x + sway;
  const ly = y - poleH + size * 0.42;
  const r = size * 0.42;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, r * 2.6);
  glow.addColorStop(0, 'rgba(255,179,71,0.55)');
  glow.addColorStop(1, 'rgba(255,179,71,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - r * 2.6, ly - r * 2.6, r * 5.2, r * 5.2);
  ctx.fillStyle = seed > 0.5 ? PAL.lantern : PAL.lanternHot;
  ctx.beginPath();
  ctx.ellipse(lx, ly, r * 0.82, r, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,20,0.45)';
  ctx.lineWidth = Math.max(1, size * 0.03);
  for (const f of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 0.82 * Math.cos(f * 1.2), r, 0, 0, 6.29);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a2d1e';
  ctx.fillRect(lx - r * 0.4, ly - r - size * 0.07, r * 0.8, size * 0.09);
  ctx.fillRect(lx - r * 0.4, ly + r, r * 0.8, size * 0.09);
}

function drawTree(ctx, x, y, size, seed) {
  ctx.fillStyle = '#3a2418';
  ctx.fillRect(x - size * 0.07, y - size * 0.9, size * 0.14, size * 0.9);
  const blobs = [[0, -1.5, 0.85], [-0.55, -1.1, 0.6], [0.55, -1.15, 0.62], [0, -1.95, 0.55]];
  for (let i = 0; i < blobs.length; i++) {
    const [bx, by, br] = blobs[i];
    ctx.fillStyle = i % 2 ? '#1f5138' : '#276647';
    ctx.beginPath();
    ctx.arc(x + bx * size, y + by * size, br * size, 0, 6.29);
    ctx.fill();
  }
  // Festival lights strung in the branches.
  for (let i = 0; i < 7; i++) {
    const a = hash01(seed * 100 + i) * 6.28;
    const d = hash01(seed * 200 + i) * size * 0.8;
    ctx.fillStyle = i % 3 ? PAL.lantern : PAL.teal;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y - size * 1.45 + Math.sin(a) * d * 0.7, Math.max(1.4, size * 0.05), 0, 6.29);
    ctx.fill();
  }
}

function drawBanner(ctx, x, y, size, seed) {
  const h = size * 2.2;
  ctx.strokeStyle = '#2b1d3f';
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  const colours = ['#ef476f', '#ffc857', '#2ec4b6', '#f4ead2'];
  ctx.fillStyle = colours[Math.floor(seed * 4) % 4];
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + size * 1.05, y - h + size * 0.3);
  ctx.lineTo(x, y - h + size * 0.62);
  ctx.closePath();
  ctx.fill();
}

function drawStall(ctx, x, y, size, seed) {
  const w = size * 1.9;
  const h = size * 1.05;
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#ffe9c4';
  ctx.fillRect(x - w / 2 + size * 0.12, y - h + size * 0.3, w - size * 0.24, h - size * 0.42);
  // Striped awning.
  const stripes = ['#c9403d', '#f4ead2'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = stripes[i % 2];
    const sx = x - w / 2 - size * 0.14 + (w + size * 0.28) * i / 6;
    ctx.beginPath();
    ctx.moveTo(sx, y - h - size * 0.34);
    ctx.lineTo(sx + (w + size * 0.28) / 6, y - h - size * 0.34);
    ctx.lineTo(sx + (w + size * 0.28) / 6 + size * 0.1, y - h + size * 0.06);
    ctx.lineTo(sx + size * 0.1, y - h + size * 0.06);
    ctx.closePath();
    ctx.fill();
  }
  drawLantern(ctx, x - w / 2, y, size * 0.55, seed, 0);
  drawLantern(ctx, x + w / 2, y, size * 0.55, 1 - seed, 2);
}

function drawRock(ctx, x, y, size, seed) {
  ctx.fillStyle = '#5a5470';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.8, y);
  ctx.lineTo(x - size * 0.45, y - size * (0.55 + seed * 0.3));
  ctx.lineTo(x + size * 0.1, y - size * 0.85);
  ctx.lineTo(x + size * 0.75, y - size * 0.35);
  ctx.lineTo(x + size * 0.85, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,246,227,0.18)';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.45, y - size * (0.55 + seed * 0.3));
  ctx.lineTo(x + size * 0.1, y - size * 0.85);
  ctx.lineTo(x + size * 0.3, y);
  ctx.lineTo(x - size * 0.2, y);
  ctx.closePath();
  ctx.fill();
}

function drawStand(ctx, x, y, size, seed, time) {
  const w = size * 3.4;
  const h = size * 1.7;
  ctx.fillStyle = '#33255c';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = '#241a4d';
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - size * 0.3, y - h);
  ctx.lineTo(x, y - h - size * 0.75);
  ctx.lineTo(x + w / 2 + size * 0.3, y - h);
  ctx.closePath();
  ctx.fill();
  // A crowd of bobbing heads in festival colours.
  const colours = ['#ffc857', '#ef476f', '#2ec4b6', '#f4ead2', '#ff7b54', '#4cc9f0'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 16; i++) {
      const hx = x - w / 2 + (i + 0.5) * w / 16;
      const hy = y - h + size * 0.28 + row * size * 0.36
        + Math.sin(time * 5 + i * 1.3 + row * 2 + seed * 9) * size * 0.035;
      ctx.fillStyle = colours[(i + row * 3) % colours.length];
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(1.2, size * 0.085), 0, 6.29);
      ctx.fill();
    }
  }
}

function drawGantry(ctx, x, y, roadHalfW, size, time) {
  const top = y - size * 3.1;
  ctx.fillStyle = '#2b1d3f';
  const postW = Math.max(3, size * 0.16);
  ctx.fillRect(x - roadHalfW - postW, top, postW, y - top);
  ctx.fillRect(x + roadHalfW, top, postW, y - top);
  ctx.fillRect(x - roadHalfW - postW, top, roadHalfW * 2 + postW * 2, size * 0.55);
  ctx.fillStyle = PAL.paper;
  ctx.font = `bold ${Math.max(9, size * 0.34)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN GRAND PRIX', x, top + size * 0.29);
  // A string of lanterns under the beam.
  const count = 9;
  for (let i = 0; i < count; i++) {
    const lx = x - roadHalfW + (i + 0.5) * roadHalfW * 2 / count;
    const sag = Math.sin(i / (count - 1) * Math.PI) * size * 0.22;
    drawLantern(ctx, lx, top + size * 0.55 + sag + size * 0.5, size * 0.34, hash01(i * 3), time);
  }
}

function drawSprite(ctx, world, seg, sprite, scale, destX, destY, clipY) {
  // size is the road's half-width in pixels at this depth.
  const size = scale * ROAD_W * W * 0.5 * sprite.scale;
  if (size < 2) return;
  ctx.save();
  if (clipY != null) {
    ctx.beginPath();
    ctx.rect(0, 0, W, clipY);
    ctx.clip();
  }
  const seed = hash01(seg.index * 131 + Math.round(sprite.offset * 10));
  switch (sprite.kind) {
    case 'lantern': drawLantern(ctx, destX, destY, size * 0.15, seed, world.time); break;
    case 'tree': drawTree(ctx, destX, destY, size * 0.21, seed); break;
    case 'banner': drawBanner(ctx, destX, destY, size * 0.2, seed); break;
    case 'stall': drawStall(ctx, destX, destY, size * 0.28, seed); break;
    case 'rock': drawRock(ctx, destX, destY, size * 0.2, seed); break;
    case 'stand': drawStand(ctx, destX, destY, size * 0.2, seed, world.time); break;
    case 'gantry': drawGantry(ctx, destX, destY, size * 1.04, size * 0.3, world.time); break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- karts

// A kart from behind: fat rear wheels, seat, driver with helmet and
// scarf, exhaust puffs. `lean` tilts it in corners and drifts.
export function drawKart(ctx, x, y, size, style, opts = {}) {
  const { lean = 0, spin = 0, boost = false, shield = false, surge = false, time = 0, name = null } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean * 0.16 + (spin > 0 ? Math.sin(time * 26) * 0.5 : 0));
  const s = size;

  // Ground shadow.
  ctx.fillStyle = 'rgba(10,6,26,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.04, s * 0.62, s * 0.13, 0, 0, 6.29);
  ctx.fill();

  if (boost) {
    // Rocket flames from both exhausts.
    for (const side of [-1, 1]) {
      const fx = side * s * 0.3;
      const flick = 0.8 + Math.sin(time * 40 + side) * 0.3;
      const grad = ctx.createLinearGradient(fx, 0, fx, s * 0.85 * flick);
      grad.addColorStop(0, 'rgba(255,240,180,0.95)');
      grad.addColorStop(0.4, 'rgba(255,140,60,0.85)');
      grad.addColorStop(1, 'rgba(220,50,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - s * 0.11, -s * 0.12);
      ctx.lineTo(fx + s * 0.11, -s * 0.12);
      ctx.lineTo(fx, s * 0.85 * flick);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear wheels.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#17121f';
    roundRect(ctx, side * s * 0.52 - s * 0.14, -s * 0.42, s * 0.28, s * 0.46, s * 0.09);
    ctx.fill();
    ctx.fillStyle = '#3d3654';
    ctx.beginPath();
    ctx.arc(side * s * 0.52, -s * 0.19, s * 0.085, 0, 6.29);
    ctx.fill();
    // Front wheels peeking out.
    ctx.fillStyle = '#1e1828';
    roundRect(ctx, side * s * 0.44 - s * 0.09, -s * 0.78, s * 0.18, s * 0.3, s * 0.06);
    ctx.fill();
  }

  // Chassis and seat back.
  ctx.fillStyle = style.kart;
  roundRect(ctx, -s * 0.46, -s * 0.62, s * 0.92, s * 0.5, s * 0.14);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  roundRect(ctx, -s * 0.46, -s * 0.3, s * 0.92, s * 0.18, s * 0.09);
  ctx.fill();
  ctx.fillStyle = '#fff6e3';
  roundRect(ctx, -s * 0.16, -s * 0.58, s * 0.32, s * 0.3, s * 0.06);
  ctx.fill();
  ctx.fillStyle = PAL.ink;
  ctx.font = `bold ${s * 0.24}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.number || '7', 0, -s * 0.42);

  // Exhaust pipes.
  ctx.fillStyle = '#8d86a8';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * s * 0.3 - s * 0.07, -s * 0.24, s * 0.14, s * 0.14, s * 0.04);
    ctx.fill();
  }

  // Driver: shoulders, arms to the wheel, helmet with stripe, scarf.
  ctx.fillStyle = style.kart;
  roundRect(ctx, -s * 0.3, -s * 0.98, s * 0.6, s * 0.44, s * 0.18);
  ctx.fill();
  ctx.strokeStyle = style.kart;
  ctx.lineWidth = s * 0.13;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.28, -s * 0.86);
    ctx.lineTo(side * s * 0.17, -s * 0.68);
    ctx.stroke();
  }
  // Scarf fluttering behind.
  ctx.fillStyle = style.helm;
  ctx.beginPath();
  const flutter = Math.sin(time * 11 + x * 0.01) * s * 0.05;
  ctx.moveTo(-s * 0.1, -s * 1.02);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.92 + flutter, -s * 0.42, -s * 0.72 + flutter);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.78, -s * 0.05, -s * 0.9);
  ctx.closePath();
  ctx.fill();
  // Helmet.
  ctx.fillStyle = style.helm;
  ctx.beginPath();
  ctx.arc(0, -s * 1.06, s * 0.2, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.07, -s * 1.14, s * 0.065, s * 0.1, -0.5, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = style.kart;
  ctx.fillRect(-s * 0.04, -s * 1.26, s * 0.08, s * 0.22);

  if (shield || surge) {
    ctx.strokeStyle = surge ? 'rgba(255,200,87,0.9)' : 'rgba(140,220,255,0.85)';
    ctx.fillStyle = surge ? 'rgba(255,200,87,0.14)' : 'rgba(140,220,255,0.13)';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.72, s * 0.78, s * 0.85, 0, 0, 6.29);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (name) {
    ctx.font = `bold ${Math.min(20, Math.max(11, size * 0.17))}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,14,43,0.55)';
    const w = ctx.measureText(name).width + 14;
    roundRect(ctx, x - w / 2, y - size * 1.52, w, Math.max(17, size * 0.26), 8);
    ctx.fill();
    ctx.fillStyle = PAL.paper;
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x, y - size * 1.52 + Math.max(17, size * 0.26) / 2 + 1);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// -------------------------------------------------------------- pickups

function drawPickup(ctx, world, pickup, scale, destX, destY, clipY) {
  const size = scale * ROAD_W * W * 0.25;
  if (size < 3) return;
  ctx.save();
  if (clipY != null) {
    ctx.beginPath();
    ctx.rect(0, 0, W, clipY);
    ctx.clip();
  }
  if (pickup.kind === 'box') {
    // A glowing glass cube with a question lantern inside, bobbing.
    const bob = Math.sin(world.time * 3.2 + destX * 0.02) * size * 0.05;
    const s = size * 0.34;
    const cx = destX;
    const cy = destY - s * 1.15 + bob;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 2.1);
    glow.addColorStop(0, 'rgba(255,200,87,0.5)');
    glow.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - s * 2.1, cy - s * 2.1, s * 4.2, s * 4.2);
    ctx.fillStyle = 'rgba(255,246,227,0.28)';
    ctx.strokeStyle = 'rgba(255,220,150,0.95)';
    ctx.lineWidth = Math.max(1, s * 0.06);
    roundRect(ctx, cx - s / 2, cy - s / 2, s, s, s * 0.16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PAL.gold;
    ctx.font = `bold ${s * 0.72}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + s * 0.03);
  } else if (pickup.kind === 'coin') {
    const s = size * 0.2;
    const squash = Math.abs(Math.cos(world.time * 4 + destX * 0.03));
    ctx.fillStyle = PAL.gold;
    ctx.strokeStyle = '#b97e10';
    ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.beginPath();
    ctx.ellipse(destX, destY - s * 0.9, s * 0.5 * (0.25 + squash * 0.75), s * 0.62, 0, 0, 6.29);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a5d08';
    ctx.font = `bold ${s * 0.7}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (squash > 0.45) ctx.fillText('L', destX, destY - s * 0.88);
  } else if (pickup.kind === 'slick') {
    const s = size * 0.42;
    ctx.fillStyle = 'rgba(24,16,44,0.88)';
    ctx.beginPath();
    ctx.ellipse(destX, destY - s * 0.08, s * 0.72, s * 0.2, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,120,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(destX - s * 0.22, destY - s * 0.14, s * 0.3, s * 0.07, -0.2, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

// Boost pads are painted on the road surface itself.
function drawPad(ctx, x1, y1, w1, x2, y2, w2, offset, time) {
  const half1 = w1 * 0.17;
  const half2 = w2 * 0.17;
  const cx1 = x1 + offset * w1;
  const cx2 = x2 + offset * w2;
  const pulse = 0.65 + Math.sin(time * 9) * 0.3;
  ctx.fillStyle = `rgba(46,196,182,${pulse})`;
  polygon(ctx, cx1 - half1, y1, cx1 + half1, y1, cx2 + half2, y2, cx2 - half2, y2, ctx.fillStyle);
  ctx.fillStyle = `rgba(255,246,227,${pulse})`;
  const midY = (y1 + y2) / 2;
  const midX = (cx1 + cx2) / 2;
  const midHalf = (half1 + half2) / 2;
  ctx.beginPath();
  ctx.moveTo(midX - midHalf * 0.7, midY + (y1 - y2) * 0.18);
  ctx.lineTo(midX, midY - (y1 - y2) * 0.3);
  ctx.lineTo(midX + midHalf * 0.7, midY + (y1 - y2) * 0.18);
  ctx.lineTo(midX, midY + (y1 - y2) * 0.02);
  ctx.closePath();
  ctx.fill();
}

// ----------------------------------------------------------------- road

function drawRoad(ctx, world) {
  const { track, player } = world;
  const segments = track.segments;
  const cameraPos = wrapZ(player.distance - PLAYER_Z, track.trackLength);
  const baseSeg = track.segmentAt(cameraPos);
  const basePct = cameraPos % SEG_LEN / SEG_LEN;
  const playerSeg = track.segmentAt(player.distance);
  const playerPct = wrapZ(player.distance, track.trackLength) % SEG_LEN / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  const maxY = H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  let clipY = maxY;

  const shakeX = player.shake > 0 ? (hash01(Math.floor(world.time * 60)) - 0.5) * 14 * player.shake : 0;
  const shakeY = player.shake > 0 ? (hash01(Math.floor(world.time * 60) + 9) - 0.5) * 10 * player.shake : 0;

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(baseSeg.index + n) % segments.length];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = fogAlpha(n / DRAW_DIST);
    seg.clip = clipY;
    const camZ = cameraPos - (seg.looped ? track.trackLength : 0);
    project(seg.p1, player.offset * ROAD_W - x, playerY + CAM_H, camZ, W, H);
    project(seg.p2, player.offset * ROAD_W - x - dx, playerY + CAM_H, camZ, W, H);
    x += dx;
    dx += seg.curve;

    seg.p1.screen.x += shakeX;
    seg.p2.screen.x += shakeX;
    seg.p1.screen.y += shakeY;
    seg.p2.screen.y += shakeY;

    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= clipY) {
      seg.hidden = true;
      continue;
    }
    seg.hidden = false;
    renderSegment(ctx, world, seg);
    clipY = seg.p1.screen.y;
  }

  // Sprites, pickups and rival karts, far to near.
  for (let n = DRAW_DIST - 1; n > 0; n--) {
    const seg = segments[(baseSeg.index + n) % segments.length];
    if (seg.hidden) continue;
    for (const sprite of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_W * W / 2;
      const destY = seg.p1.screen.y;
      drawSprite(ctx, world, seg, sprite, scale, destX, destY, seg.clip);
    }
    for (const pickup of seg.pickups) {
      if (pickup.taken || pickup.kind === 'pad') continue;
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * pickup.offset * ROAD_W * W / 2;
      drawPickup(ctx, world, pickup, scale, destX, seg.p1.screen.y, seg.clip);
    }
    for (const rival of seg.karts) {
      const pct = rivalPercent(rival, track);
      const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
      const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, pct)
        + scale * rival.offset * ROAD_W * W / 2;
      const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const size = scale * ROAD_W * W * 0.5 * 0.17;
      if (size < 4) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, seg.clip);
      ctx.clip();
      drawKart(ctx, destX, destY, size,
        { kart: rival.kart, helm: rival.helm, number: String(rival.id + 1) },
        {
          lean: clamp((rival.laneTarget - rival.offset) * 1.4, -1, 1),
          spin: rival.spin,
          boost: rival.boost > 0,
          shield: rival.shield,
          time: world.time + rival.wobble,
          name: size > 34 ? rival.name : null,
        });
      ctx.restore();
    }
  }
}

function renderSegment(ctx, world, seg) {
  const { p1, p2 } = seg;
  const alt = seg.color === 0;
  const isStart = seg.index < 2;
  // Grass.
  ctx.fillStyle = alt ? PAL.grassA : PAL.grassB;
  ctx.fillRect(0, p2.screen.y, W, p1.screen.y - p2.screen.y);
  // Rumble strips.
  const r1 = p1.screen.w * 1.14;
  const r2 = p2.screen.w * 1.14;
  polygon(ctx,
    p1.screen.x - r1, p1.screen.y, p1.screen.x + r1, p1.screen.y,
    p2.screen.x + r2, p2.screen.y, p2.screen.x - r2, p2.screen.y,
    alt ? PAL.rumbleA : PAL.rumbleB);
  // Road surface; the start segments get a chequered line.
  polygon(ctx,
    p1.screen.x - p1.screen.w, p1.screen.y, p1.screen.x + p1.screen.w, p1.screen.y,
    p2.screen.x + p2.screen.w, p2.screen.y, p2.screen.x - p2.screen.w, p2.screen.y,
    isStart ? PAL.startLine : (alt ? PAL.roadA : PAL.roadB));
  if (isStart) {
    const squares = 8;
    for (let i = 0; i < squares; i++) {
      if ((i + seg.index) % 2) continue;
      const f1 = -1 + 2 * i / squares;
      const f2 = -1 + 2 * (i + 1) / squares;
      polygon(ctx,
        p1.screen.x + f1 * p1.screen.w, p1.screen.y, p1.screen.x + f2 * p1.screen.w, p1.screen.y,
        p2.screen.x + f2 * p2.screen.w, p2.screen.y, p2.screen.x + f1 * p2.screen.w, p2.screen.y,
        PAL.ink);
    }
  } else if (alt) {
    // Lane dashes.
    for (const laneX of [-1 / 3, 1 / 3]) {
      const lw1 = Math.max(1, p1.screen.w * 0.016);
      const lw2 = Math.max(1, p2.screen.w * 0.016);
      polygon(ctx,
        p1.screen.x + laneX * p1.screen.w - lw1, p1.screen.y,
        p1.screen.x + laneX * p1.screen.w + lw1, p1.screen.y,
        p2.screen.x + laneX * p2.screen.w + lw2, p2.screen.y,
        p2.screen.x + laneX * p2.screen.w - lw2, p2.screen.y,
        PAL.lane);
    }
  }
  for (const pickup of seg.pickups) {
    if (pickup.kind === 'pad' && !pickup.taken) {
      drawPad(ctx, p1.screen.x, p1.screen.y, p1.screen.w,
        p2.screen.x, p2.screen.y, p2.screen.w, pickup.offset, world.time);
    }
  }
  // Dusk haze over the distance.
  if (seg.fog > 0.01) {
    ctx.fillStyle = `rgba(198,93,123,${(seg.fog * 0.34).toFixed(3)})`;
    ctx.fillRect(0, p2.screen.y, W, p1.screen.y - p2.screen.y);
  }
}

// ------------------------------------------------------------ player kart

function drawPlayer(ctx, world) {
  const p = world.player;
  const speedFrac = p.speed / MAX_SPEED;
  const bounce = Math.sin(world.time * 26) * speedFrac * 2.2 + (p.offroad ? Math.sin(world.time * 47) * 3.4 : 0);
  const x = W / 2 + p.steerLean * 46;
  const y = H - 26 + bounce;
  const size = 185;

  // Speed lines and drift smoke.
  if (p.boost > 0 || speedFrac > 0.92) {
    ctx.strokeStyle = 'rgba(255,246,227,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = hash01(i * 7 + Math.floor(world.time * 14)) * 6.28;
      const r0 = 330 + hash01(i * 13) * 160;
      const r1 = r0 + 60 + speedFrac * 90;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H * 0.55 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, H * 0.55 + Math.sin(a) * r1 * 0.62);
      ctx.stroke();
    }
  }
  if (p.drifting) {
    for (let i = 0; i < 8; i++) {
      const t = hash01(i * 17 + Math.floor(world.time * 20));
      ctx.fillStyle = `rgba(240,235,255,${0.28 - t * 0.2})`;
      ctx.beginPath();
      ctx.arc(x - p.steerLean * 90 + (t - 0.5) * 170, y - 6 - t * 30, 14 + t * 30, 0, 6.29);
      ctx.fill();
    }
  }
  drawKart(ctx, x, y, size,
    { kart: p.kart, helm: p.helm, number: '8' },
    {
      lean: p.steerLean,
      spin: p.spin,
      boost: p.boost > 0,
      shield: p.shield,
      surge: p.surge > 0,
      time: world.time,
    });
}

// ------------------------------------------------------------------ HUD

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(24,16,52,${alpha})`;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,87,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawItemIcon(ctx, key, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  if (key === 'rocket') {
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.1, s * 0.26, s * 0.34);
    ctx.lineTo(-s * 0.26, s * 0.34);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.1, 0, -s * 0.5);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(0, -s * 0.08, s * 0.14, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, s * 0.36);
    ctx.lineTo(s * 0.16, s * 0.36);
    ctx.lineTo(0, s * 0.62);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'bubble') {
    ctx.strokeStyle = '#8cdcff';
    ctx.fillStyle = 'rgba(140,220,255,0.25)';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, 6.29);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.15, -s * 0.17, s * 0.09, s * 0.15, -0.6, 0, 6.29);
    ctx.fill();
  } else if (key === 'slick') {
    ctx.fillStyle = '#241a4d';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.24, s * 0.44, s * 0.17, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#7b5ea7';
    roundRect(ctx, -s * 0.2, -s * 0.42, s * 0.4, s * 0.58, s * 0.09);
    ctx.fill();
    ctx.fillStyle = PAL.paper;
    ctx.font = `bold ${s * 0.34}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('~', 0, -s * 0.12);
  } else if (key === 'surge') {
    drawLantern(ctx, 0, s * 0.55, s * 0.62, 0.8, 0);
  }
  ctx.restore();
}

// Off-screen rival indicators: a rival alongside or just behind the
// player is outside the chase camera's view, so without a cue the
// first sign of them is a bump. Each such rival gets a small arrow
// pill at the screen edge on their side, in their kart colour with
// their initial; the closest rival sits nearest the middle height
// and further ones stack away from it. Rivals the camera already
// shows clearly (projected well inside the frame) get no arrow.
function drawRivalIndicators(ctx, world) {
  if (world.phase !== 'race') return;
  const p = world.player;
  const sides = { '-1': [], '1': [] };
  for (const rival of world.rivals) {
    const gap = rival.distance - p.distance;
    if (gap < -2600 || gap > 400) continue;
    const side = rival.offset >= p.offset ? 1 : -1;
    // Rough projection ignoring curve/hill offsets: enough to tell
    // whether this kart is already plainly on screen.
    const camZ = PLAYER_Z + gap;
    if (camZ > 120) {
      const scale = CAM_DEPTH / camZ;
      const approxX = W / 2 + scale * (rival.offset - p.offset) * ROAD_W * W / 2;
      if (approxX > 90 && approxX < W - 90) continue;
    }
    sides[side].push({ rival, gap });
  }
  for (const side of [-1, 1]) {
    const list = sides[side].sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
    if (!list.length) continue;
    // Keep the stack clear of the standings tower / item slot on the
    // right and the minimap on the left.
    const bandTop = side > 0 ? 424 : 140;
    const bandBottom = side > 0 ? 564 : 508;
    const spacing = Math.min(52, Math.max(36, (bandBottom - bandTop) / list.length));
    const stackH = spacing * (list.length - 1) + 40;
    let top = clamp(H * 0.66 - stackH / 2, bandTop, Math.max(bandTop, bandBottom - stackH));
    for (const { rival, gap } of list) {
      const closeness = 1 - clamp(Math.abs(gap) / 2600, 0, 1);
      const pulse = Math.abs(gap) < 650 ? 0.12 * Math.sin(world.time * 7) : 0;
      ctx.globalAlpha = clamp(0.55 + closeness * 0.45 + pulse, 0.4, 1);
      const pillW = 68;
      const pillH = 40;
      const x = side < 0 ? 12 : W - 12 - pillW;
      const cy = top + pillH / 2;
      ctx.fillStyle = 'rgba(24,16,52,0.72)';
      roundRect(ctx, x, top, pillW, pillH, 12);
      ctx.fill();
      ctx.strokeStyle = rival.kart;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Arrowhead pointing out toward the rival's side.
      const tipX = side < 0 ? x + 10 : x + pillW - 10;
      const baseX = side < 0 ? x + 26 : x + pillW - 26;
      ctx.fillStyle = rival.kart;
      ctx.beginPath();
      ctx.moveTo(tipX, cy);
      ctx.lineTo(baseX, cy - 10);
      ctx.lineTo(baseX, cy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PAL.paper;
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rival.name.charAt(0), side < 0 ? x + 46 : x + pillW - 46, cy + 1);
      top += spacing;
    }
    ctx.globalAlpha = 1;
  }
}

function drawHud(ctx, world) {
  const p = world.player;

  // Position + lap, top-left.
  panel(ctx, 22, 20, 252, 104);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAL.paper;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(ordinal(world.position), 40, 78);
  const posWidth = ctx.measureText(ordinal(world.position)).width;
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#cfc6f2';
  ctx.fillText('of 8', 48 + posWidth, 78);
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillStyle = PAL.gold;
  const lapShown = Math.min(p.lap, TOTAL_LAPS);
  ctx.fillText(`LAP ${lapShown}/${TOTAL_LAPS}`, 40, 110);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#cfc6f2';
  ctx.fillText(`coins ${p.coins}`, 168, 110);

  // Race clock + best lap, top-right.
  panel(ctx, W - 274, 20, 252, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = PAL.paper;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(formatTime(world.raceTime), W - 44, 70);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#cfc6f2';
  ctx.fillText(p.bestLap ? `best lap ${formatTime(p.bestLap)}` : 'best lap --:--.-', W - 44, 102);

  // Standings tower, right side.
  const towerX = W - 196;
  const towerY = 148;
  panel(ctx, towerX, towerY, 174, 8 * 31 + 16, 0.5);
  world.standings.forEach((entry, i) => {
    const y = towerY + 30 + i * 31;
    if (entry.isPlayer) {
      ctx.fillStyle = 'rgba(255,200,87,0.28)';
      roundRect(ctx, towerX + 6, y - 21, 162, 27, 8);
      ctx.fill();
    }
    ctx.fillStyle = entry.style.kart;
    ctx.beginPath();
    ctx.arc(towerX + 24, y - 7, 8, 0, 6.29);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = entry.isPlayer ? 'bold 19px Georgia, serif' : '19px Georgia, serif';
    ctx.fillStyle = PAL.paper;
    ctx.fillText(`${i + 1}. ${entry.name}`, towerX + 40, y);
  });

  // Minimap, bottom-left: the circuit outline with every kart on it.
  const mapX = 26;
  const mapY = H - 196;
  const mapS = 168;
  panel(ctx, mapX - 8, mapY - 8, mapS + 16, mapS + 16, 0.5);
  ctx.strokeStyle = 'rgba(255,246,227,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.track.minimap.forEach((pt, i) => {
    const x = mapX + pt.x * mapS;
    const y = mapY + pt.y * mapS;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  const dot = (distance, colour, r) => {
    const frac = wrapZ(distance, world.track.trackLength) / world.track.trackLength;
    const pt = world.track.minimap[Math.floor(frac * world.track.minimap.length) % world.track.minimap.length];
    ctx.fillStyle = colour;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mapX + pt.x * mapS, mapY + pt.y * mapS, r, 0, 6.29);
    ctx.fill();
    ctx.stroke();
  };
  for (const rival of world.rivals) dot(rival.distance, rival.kart, 5);
  dot(p.distance, PAL.gold, 7);

  // Item slot, bottom-right, with the speedometer beside it.
  const slotX = W - 150;
  const slotY = H - 150;
  panel(ctx, slotX, slotY, 128, 128, 0.66);
  ctx.textAlign = 'center';
  if (p.pendingItem) {
    drawItemIcon(ctx, rouletteIcon(p.itemAge, 0.37), slotX + 64, slotY + 56, 74);
    ctx.fillStyle = '#cfc6f2';
    ctx.font = '17px Georgia, serif';
    ctx.fillText('drawing…', slotX + 64, slotY + 112);
  } else if (p.item) {
    drawItemIcon(ctx, p.item, slotX + 64, slotY + 52, 80);
    ctx.fillStyle = PAL.paper;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(ITEMS[p.item].label, slotX + 64, slotY + 104);
    ctx.fillStyle = PAL.gold;
    ctx.font = '15px Georgia, serif';
    ctx.fillText('SPACE', slotX + 64, slotY + 122);
  } else {
    ctx.fillStyle = 'rgba(207,198,242,0.6)';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('?', slotX + 64, slotY + 72);
    ctx.font = '15px Georgia, serif';
    ctx.fillText('item box', slotX + 64, slotY + 108);
  }

  const kmh = Math.round(p.speed / BOOST_SPEED * 148);
  ctx.textAlign = 'right';
  ctx.fillStyle = PAL.paper;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(String(kmh), slotX - 52, H - 52);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#cfc6f2';
  ctx.fillText('km/h', slotX - 52, H - 28);

  // Drift charge meter under the kart.
  if (p.drifting || p.drift > 0) {
    const frac = clamp(p.drift / 0.85, 0, 1);
    ctx.fillStyle = 'rgba(24,16,52,0.6)';
    roundRect(ctx, W / 2 - 90, H - 44, 180, 13, 7);
    ctx.fill();
    ctx.fillStyle = frac >= 1 ? PAL.gold : PAL.teal;
    roundRect(ctx, W / 2 - 90, H - 44, 180 * frac, 13, 7);
    ctx.fill();
  }

  drawRivalIndicators(ctx, world);

  // Banner announcements, centre screen.
  if (world.banner && world.time < world.bannerUntil) {
    const remain = world.bannerUntil - world.time;
    ctx.globalAlpha = clamp(remain / 0.35, 0, 1);
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillStyle = 'rgba(20,14,43,0.65)';
    const w = ctx.measureText(world.banner).width + 64;
    roundRect(ctx, W / 2 - w / 2, 128, w, 78, 20);
    ctx.fill();
    ctx.fillStyle = PAL.paper;
    ctx.fillText(world.banner, W / 2, 182);
    ctx.globalAlpha = 1;
  }

  if (world.paused) {
    ctx.fillStyle = 'rgba(16,10,38,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PAL.paper;
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText('Paused', W / 2, H / 2 - 10);
    ctx.font = '22px Georgia, serif';
    ctx.fillText('P to resume · R to restart', W / 2, H / 2 + 34);
  }
}

// -------------------------------------------------------- title / finish

function drawTitle(ctx, world) {
  // Lantern strings across the top of the frame.
  for (let row = 0; row < 2; row++) {
    const y0 = 26 + row * 54;
    ctx.strokeStyle = 'rgba(20,14,43,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, y0);
    ctx.quadraticCurveTo(W / 2, y0 + 66, W + 10, y0);
    ctx.stroke();
    for (let i = 0; i < 13; i++) {
      const t = (i + 0.5) / 13;
      const x = lerp(-10, W + 10, t);
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + 66) + t * t * y0;
      drawLantern(ctx, x, y + 34, 17 - row * 3, hash01(i * 7 + row), world.time);
    }
  }

  panel(ctx, W / 2 - 380, 168, 760, 372, 0.72);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText('Lantern Grand Prix', W / 2, 262);
  ctx.fillStyle = PAL.paper;
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillText('Eight karts. Three laps. One very smug winner.', W / 2, 306);
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = '#e6defc';
  const lines = [
    'Start at the back of the grid and charge through the pack.',
    'Grab the glowing item boxes — rockets, bubbles, slicks, surges.',
    'Drift the hairpin, ride the teal boost pads, mind the grass.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 352 + i * 32));
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#cfc6f2';
  ctx.fillText('↑ drive · ← → steer · Shift drift · Space item · P pause · M mute', W / 2, 466);
  const pulse = 0.75 + Math.sin(world.time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('Press Enter or click to race', W / 2, 514);
  ctx.globalAlpha = 1;
}

function drawCountdown(ctx, world) {
  const stage = Math.ceil(world.countdown - 0.6);
  const frac = (world.countdown - 0.6) % 1;
  ctx.textAlign = 'center';
  // Three lanterns over the gantry light up in turn.
  for (let i = 0; i < 3; i++) {
    const x = W / 2 + (i - 1) * 120;
    const lit = stage <= 3 - i;
    ctx.fillStyle = 'rgba(24,16,52,0.7)';
    ctx.beginPath();
    ctx.arc(x, 168, 44, 0, 6.29);
    ctx.fill();
    if (lit) {
      const glow = ctx.createRadialGradient(x, 168, 2, x, 168, 58);
      glow.addColorStop(0, 'rgba(255,179,71,0.65)');
      glow.addColorStop(1, 'rgba(255,179,71,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 60, 108, 120, 120);
      ctx.fillStyle = i === 2 ? PAL.gold : PAL.lanternHot;
      ctx.beginPath();
      ctx.ellipse(x, 168, 23, 29, 0, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,40,20,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, 168, 11, 29, 0, 0, 6.29);
      ctx.stroke();
    }
    else {
      ctx.fillStyle = 'rgba(207,198,242,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, 168, 22, 27, 0, 0, 6.29);
      ctx.fill();
    }
  }
  if (stage >= 1 && stage <= 3) {
    ctx.globalAlpha = clamp(frac * 2.4, 0, 1);
    ctx.fillStyle = PAL.paper;
    ctx.font = 'bold 120px Georgia, serif';
    ctx.fillText(String(stage), W / 2, 360);
    ctx.globalAlpha = 1;
  }
}

function drawFinish(ctx, world) {
  const p = world.player;
  // Confetti first, card over it.
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x * W, c.y * H);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  panel(ctx, W / 2 - 330, 120, 660, 452, 0.8);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(world.position === 1 ? 'You win the Lantern GP!' : `You finish ${ordinal(world.position)}`, W / 2, 196);
  ctx.fillStyle = PAL.paper;
  ctx.font = '24px Georgia, serif';
  ctx.fillText(
    `Time ${formatTime(p.finishedAt)} · best lap ${formatTime(p.bestLap)} · ${p.coins} coins`,
    W / 2, 240);

  // Final standings with gaps.
  world.standings.forEach((entry, i) => {
    const y = 292 + i * 34;
    if (entry.isPlayer) {
      ctx.fillStyle = 'rgba(255,200,87,0.3)';
      roundRect(ctx, W / 2 - 260, y - 25, 520, 32, 9);
      ctx.fill();
    }
    ctx.fillStyle = entry.style.kart;
    ctx.beginPath();
    ctx.arc(W / 2 - 228, y - 8, 10, 0, 6.29);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = entry.isPlayer ? 'bold 23px Georgia, serif' : '23px Georgia, serif';
    ctx.fillStyle = PAL.paper;
    ctx.fillText(`${i + 1}. ${entry.name}`, W / 2 - 204, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfc6f2';
    const gap = (world.standings[0].distance - entry.distance) / MAX_SPEED;
    ctx.fillText(i === 0 ? '—' : `+${gap.toFixed(1)}s`, W / 2 + 238, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.gold;
  ctx.font = 'bold 26px Georgia, serif';
  const pulse = 0.75 + Math.sin(world.time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillText('Enter to race again', W / 2, 552);
  ctx.globalAlpha = 1;
}

// ----------------------------------------------------------------- main

export function render(ctx, world) {
  drawSky(ctx, world);
  drawRoad(ctx, world);
  if (world.phase !== 'title') drawPlayer(ctx, world);
  else drawPlayer(ctx, world);
  if (world.phase === 'race' || world.phase === 'finish' || world.phase === 'countdown') {
    drawHud(ctx, world);
  }
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'countdown') drawCountdown(ctx, world);
  if (world.phase === 'finish') drawFinish(ctx, world);
}
