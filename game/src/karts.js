// karts.js — the seven rival drivers. Each rival is a distance along
// the track plus a lateral offset; they pick lanes, drift toward item
// boxes, slow for the hairpin, spin when they hit a slick or a surging
// player, and rubber-band gently so the pack stays a race, not a parade.

import { MAX_SPEED, SEG_LEN, RIVALS } from './config.js';
import { clamp, loopGap, wrapZ } from './random.js';

export function createRivals(rng) {
  return RIVALS.map((style, i) => ({
    ...style,
    id: i,
    distance: 0,        // total race distance (can be negative on the grid)
    offset: 0,          // lateral position, -1..1 is the road
    laneTarget: 0,
    laneTimer: rng.range(1, 3),
    speed: 0,
    spin: 0,            // seconds of spinning left
    boost: 0,           // seconds of item boost left
    shield: false,
    finishedAt: null,
    wobble: rng.range(0, Math.PI * 2),
  }));
}

// Place the field on the grid: two karts per row, player at the back
// so the first lap is a charge through traffic.
export function placeOnGrid(rivals, player, track) {
  const lanePattern = [-0.52, 0.34, -0.14, 0.6, -0.62, 0.12, -0.34, 0.5];
  const slots = lanePattern.map((offset, i) => ({
    dist: track.gridDistance(i),
    offset,
  }));
  rivals.forEach((rival, i) => {
    rival.distance = slots[i].dist;
    rival.offset = slots[i].offset;
    rival.laneTarget = slots[i].offset;
    rival.speed = 0;
    rival.spin = 0;
    rival.boost = 0;
    rival.finishedAt = null;
  });
  player.distance = slots[7].dist;
  player.offset = slots[7].offset;
}

function targetSpeed(rival, world) {
  const seg = world.track.segmentAt(rival.distance);
  const ahead = world.track.segmentAt(rival.distance + SEG_LEN * 6);
  // Ease off where the road bends hard; the hairpin bites everyone.
  const bend = Math.max(Math.abs(seg.curve), Math.abs(ahead.curve));
  const cornerFactor = clamp(1 - Math.max(0, bend - 2.2) * 0.055, 0.72, 1);
  let pace = rival.pace * cornerFactor;
  // Gentle rubber-banding around the player keeps the fight honest:
  // far ahead they cruise a touch, far behind they find a second wind.
  const gap = rival.distance - world.player.distance;
  if (gap > 9000) pace *= 0.965;
  else if (gap < -9000) pace *= 1.045;
  else if (gap < -3500) pace *= 1.02;
  if (rival.boost > 0) pace = Math.max(pace, 1.22);
  return MAX_SPEED * pace;
}

export function updateRivals(world, dt) {
  const { rivals, rng, track, raceTime } = world;
  for (const rival of rivals) {
    rival.wobble += dt * 7;
    if (rival.spin > 0) {
      rival.spin -= dt;
      rival.speed = Math.max(0, rival.speed - MAX_SPEED * dt * 1.6);
    } else {
      const target = targetSpeed(rival, world);
      const accel = rival.speed < target ? MAX_SPEED / 5.2 : MAX_SPEED / 2.4;
      rival.speed += clamp(target - rival.speed, -accel * dt, accel * dt);
      if (rival.boost > 0) rival.boost -= dt;
    }
    rival.distance += rival.speed * dt;

    // Lane choice: wander, but home in on an item box when one is near
    // and the kart is not already glowing with a boost.
    rival.laneTimer -= dt;
    if (rival.laneTimer <= 0) {
      rival.laneTimer = rng.range(1.2, 3.4) / rival.wander;
      rival.laneTarget = rng.range(-0.78, 0.78);
    }
    const seg = track.segmentAt(rival.distance + SEG_LEN * 3);
    for (const pickup of seg.pickups) {
      if (pickup.kind === 'box' && !pickup.taken && rival.boost <= 0) {
        rival.laneTarget = pickup.offset;
      }
      if (pickup.kind === 'slick' && Math.abs(pickup.offset - rival.offset) < 0.3) {
        rival.laneTarget = pickup.offset > 0 ? -0.7 : 0.7; // swerve!
      }
    }
    const laneRate = 0.85 * rival.wander + 0.35;
    rival.offset += clamp(rival.laneTarget - rival.offset, -laneRate * dt, laneRate * dt);
    rival.offset = clamp(rival.offset, -0.92, 0.92);

    // Pickups the rival actually touches.
    const here = track.segmentAt(rival.distance);
    for (const pickup of here.pickups) {
      if (pickup.taken) continue;
      if (Math.abs(pickup.offset - rival.offset) > 0.34) continue;
      if (pickup.kind === 'box') {
        pickup.taken = true;
        pickup.respawnAt = raceTime + 6;
        // Rivals mostly get rockets; sometimes a guard bubble.
        if (rng.chance(0.62)) rival.boost = rng.range(1.1, 1.9);
        else rival.shield = true;
      } else if (pickup.kind === 'pad') {
        rival.boost = Math.max(rival.boost, 0.9);
      } else if (pickup.kind === 'slick' && pickup.owner !== rival.id) {
        if (rival.shield) {
          rival.shield = false;
        } else if (rival.spin <= 0) {
          rival.spin = 1.5;
          world.events.push({ type: 'rivalSpin', name: rival.name });
        }
        pickup.taken = true;
      }
    }

    if (rival.finishedAt == null && rival.distance >= world.raceDistance) {
      rival.finishedAt = raceTime;
    }
  }

  // Rivals should not ghost through each other: the kart behind
  // matches speed and looks for a way around.
  const sorted = [...rivals].sort((a, b) => b.distance - a.distance);
  for (let i = 1; i < sorted.length; i++) {
    const front = sorted[i - 1];
    const back = sorted[i];
    const gap = front.distance - back.distance;
    if (gap < SEG_LEN * 1.1 && Math.abs(front.offset - back.offset) < 0.42) {
      back.speed = Math.min(back.speed, front.speed * 0.99);
      back.laneTarget = front.offset > 0 ? -0.75 : 0.75;
    }
  }
}

// Bucket rivals into segments for the renderer, back to front.
export function indexRivals(world) {
  for (const seg of world.track.segments) seg.karts.length = 0;
  for (const rival of world.rivals) {
    const seg = world.track.segmentAt(rival.distance);
    seg.karts.push(rival);
  }
}

export function rivalPercent(rival, track) {
  return wrapZ(rival.distance, track.trackLength) % SEG_LEN / SEG_LEN;
}

export { loopGap };
