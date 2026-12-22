// track.js — builds the Lantern Circuit: a looped pseudo-3D road made
// of segments, each with a curve, a hill height, roadside decoration,
// and gameplay furniture (item boxes, coins, boost pads, slicks).
//
// The circuit is a hand-authored sequence of straights, sweepers and
// hairpins so a lap has a shape you can learn: a lantern-lit start
// straight, the plum-hill climb, a lakeside S-bend, the festival
// hairpin, and a fast downhill run back to the gantry.

import { SEG_LEN, RUMBLE, PAL } from './config.js';
import { easeInOut, hash01, wrapZ } from './random.js';

const LENGTH = { none: 0, short: 18, medium: 34, long: 55 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };
const HILL = { none: 0, low: 1.6, medium: 3.2, high: 5 };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [],   // roadside decoration: {kind, offset, scale}
    pickups: [],   // gameplay: {kind: 'box'|'coin'|'pad'|'slick', offset, taken, owner}
    karts: [],     // rivals currently in this segment (filled per frame)
    fog: 0,
    clip: 0,
    looped: false,
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, curve * (n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, curve * (1 - n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function addStraight(segments, num = LENGTH.medium) {
  addRoad(segments, num, num, num, CURVE.none, HILL.none);
}
function addCurve(segments, num, curve, hill) {
  addRoad(segments, num, num, num, curve, hill);
}
function addHill(segments, num, hill) {
  addRoad(segments, num, num, num, CURVE.none, hill);
}
function addSCurves(segments) {
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.none);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.easy, -HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, -HILL.medium);
}

// The circuit, section by section. Heights must sum to zero so the
// loop closes flat at the start gantry.
function buildRoad() {
  const segments = [];
  addStraight(segments, LENGTH.short);                    // start straight
  addCurve(segments, LENGTH.medium, CURVE.easy, HILL.low); // lantern bend
  addHill(segments, LENGTH.medium, HILL.medium);           // plum-hill climb
  addCurve(segments, LENGTH.long, CURVE.medium, HILL.none);// hilltop sweeper
  addSCurves(segments);                                    // lakeside S-bend
  addCurve(segments, LENGTH.medium, -CURVE.hard, -HILL.low); // festival hairpin
  addStraight(segments, LENGTH.long);                      // market straight
  addCurve(segments, LENGTH.medium, -CURVE.medium, HILL.low);
  addHill(segments, LENGTH.medium, -HILL.high);            // the big drop
  addCurve(segments, LENGTH.long, CURVE.easy, -HILL.low);  // downhill run
  addCurve(segments, LENGTH.medium, -CURVE.easy, HILL.none);
  addStraight(segments, LENGTH.short);                     // back to the gantry
  // Ease the final heights back to the start line's height.
  const totalY = lastY(segments);
  const tail = Math.min(segments.length, 60);
  for (let i = 0; i < tail; i++) {
    const seg = segments[segments.length - tail + i];
    const t = (i + 1) / tail;
    seg.p2.world.y -= totalY * t;
    if (i + 1 < tail) segments[segments.length - tail + i + 1].p1.world.y = seg.p2.world.y;
  }
  segments[segments.length - 1].p2.world.y = 0;
  return segments;
}

const DECOR_KINDS = ['lantern', 'tree', 'banner', 'stall', 'rock', 'lantern', 'tree', 'lantern'];

function decorate(segments) {
  const n = segments.length;
  for (let i = 0; i < n; i++) {
    const seg = segments[i];
    // Lantern poles line both verges; other dressing alternates sides.
    if (i % 6 === 0) {
      seg.sprites.push({ kind: 'lantern', offset: -1.55, scale: 1 });
      seg.sprites.push({ kind: 'lantern', offset: 1.55, scale: 1 });
    }
    if (i % 9 === 4) {
      const side = hash01(i * 7) > 0.5 ? 1 : -1;
      seg.sprites.push({
        kind: DECOR_KINDS[Math.floor(hash01(i * 13) * DECOR_KINDS.length)],
        offset: side * (2.1 + hash01(i * 3) * 1.6),
        scale: 0.8 + hash01(i * 5) * 0.7,
      });
    }
    if (i % 14 === 7) {
      const side = hash01(i * 11) > 0.5 ? 1 : -1;
      seg.sprites.push({ kind: 'tree', offset: side * (3 + hash01(i) * 2.5), scale: 1.1 + hash01(i * 17) });
    }
  }
  // The start gantry and grandstands sit just past the line.
  for (const idx of [2, 3]) {
    segments[idx].sprites.push({ kind: 'stand', offset: -2.6, scale: 1.4 });
    segments[idx].sprites.push({ kind: 'stand', offset: 2.6, scale: 1.4 });
  }
  segments[0].sprites.push({ kind: 'gantry', offset: 0, scale: 1 });
}

function placePickups(segments) {
  const n = segments.length;
  // Item-box rows: five boxes across the road, roughly every eighth of
  // a lap, never on the start straight so the grid settles first.
  const boxRows = [0.09, 0.21, 0.34, 0.47, 0.6, 0.73, 0.86, 0.95];
  for (const frac of boxRows) {
    const seg = segments[Math.floor(frac * n)];
    for (const offset of [-0.72, -0.36, 0, 0.36, 0.72]) {
      seg.pickups.push({ kind: 'box', offset, taken: false, respawnAt: 0 });
    }
  }
  // Coin arcs reward the racing line through the bends.
  for (let i = 30; i < n - 20; i += 95) {
    const lane = (hash01(i * 19) - 0.5) * 1.1;
    for (let k = 0; k < 5; k++) {
      segments[i + k * 2].pickups.push({
        kind: 'coin', offset: lane + Math.sin(k / 4 * Math.PI) * 0.25,
        taken: false, respawnAt: 0,
      });
    }
  }
  // Boost pads on corner exits and the downhill run.
  for (const frac of [0.16, 0.42, 0.56, 0.8, 0.9]) {
    const seg = segments[Math.floor(frac * n)];
    seg.pickups.push({ kind: 'pad', offset: -0.45, taken: false, respawnAt: 0 });
    seg.pickups.push({ kind: 'pad', offset: 0.45, taken: false, respawnAt: 0 });
  }
}

// A stylised top-down outline for the minimap: a closed circuit shape
// with a hairpin kink, sampled once per segment so kart dots can be
// placed by lap fraction.
function buildMinimap(segments) {
  const points = [];
  const n = segments.length;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2;
    const r = 0.37 + 0.09 * Math.sin(t * 3 + 0.7) + 0.045 * Math.sin(t * 5 - 1.2);
    points.push({
      x: 0.5 + Math.cos(t - Math.PI / 2) * r,
      y: 0.5 + Math.sin(t - Math.PI / 2) * r * 0.86,
    });
  }
  return points;
}

export function buildTrack() {
  const segments = buildRoad();
  decorate(segments);
  placePickups(segments);
  const trackLength = segments.length * SEG_LEN;
  return {
    segments,
    trackLength,
    minimap: buildMinimap(segments),
    segmentAt(z) {
      const idx = Math.floor(wrapZ(z, trackLength) / SEG_LEN) % segments.length;
      return segments[idx];
    },
    // Where the start/finish line is painted (segment 0) and the grid
    // slots just behind it, in race-distance units.
    gridDistance(slot) {
      return -slot * SEG_LEN * 2.2;
    },
  };
}

export { PAL };
