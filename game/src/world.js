// world.js — race state and rules. Phases: title → countdown → race →
// finish. The player is a distance + lateral offset with kart physics
// (throttle, brake, drift-charge mini-boost, off-road drag, curve
// push); rivals come from karts.js; items from items.js. The renderer
// only reads this state, and events[] carries one-shot happenings
// (sounds, banners) out to main.js each step.

import {
  MAX_SPEED, BOOST_SPEED, OFFROAD_MAX, ACCEL, BRAKE, DECEL,
  OFFROAD_DECEL, STEER, DRIFT_STEER, DRIFT_MIN, DRIFT_CHARGE_TIME,
  CENTRIFUGAL, SEG_LEN, TOTAL_LAPS, PLAYER_STYLE,
} from './config.js';
import { clamp, wrapZ } from './random.js';
import { buildTrack } from './track.js';
import { createRivals, placeOnGrid, updateRivals, indexRivals } from './karts.js';
import { rollItem, useItem, ROULETTE_TIME } from './items.js';

export function createWorld(rng) {
  const track = buildTrack();
  const world = {
    rng,
    track,
    raceDistance: track.trackLength * TOTAL_LAPS,
    phase: 'title',       // title | countdown | race | finish
    paused: false,
    time: 0,              // wall clock for animation
    raceTime: 0,
    countdown: 0,
    countStage: 4,        // 3,2,1,0(GO) beeps already fired
    banner: '',
    bannerUntil: 0,
    events: [],
    confetti: [],
    player: {
      ...PLAYER_STYLE,
      distance: 0, offset: 0, speed: 0, steerLean: 0,
      item: null, pendingItem: null, itemAge: 0,
      boost: 0, surge: 0, shield: false, spin: 0,
      drift: 0, drifting: false, coins: 0,
      lap: 1, lapStart: 0, lapTimes: [], bestLap: null,
      finishedAt: null, shake: 0, offroad: false,
    },
    rivals: createRivals(rng),
    position: 8,
    standings: [],
  };
  placeOnGrid(world.rivals, world.player, track);
  computeStandings(world);
  indexRivals(world);
  return world;
}

export function startCountdown(world) {
  // Fresh pickups every race: boxes back, dropped slicks swept away.
  for (const seg of world.track.segments) {
    seg.pickups = seg.pickups.filter((p) => p.kind !== 'slick');
    for (const p of seg.pickups) { p.taken = false; p.respawnAt = 0; }
  }
  const p = world.player;
  Object.assign(p, {
    speed: 0, item: null, pendingItem: null, itemAge: 0, boost: 0,
    surge: 0, shield: false, spin: 0, drift: 0, coins: 0, lap: 1,
    lapStart: 0, lapTimes: [], bestLap: null, finishedAt: null, shake: 0,
  });
  placeOnGrid(world.rivals, p, world.track);
  world.phase = 'countdown';
  world.countdown = 3.6;
  world.countStage = 4;
  world.raceTime = 0;
  world.confetti = [];
  setBanner(world, 'On your marks…', 1.2);
  computeStandings(world);
}

function setBanner(world, text, seconds) {
  world.banner = text;
  world.bannerUntil = world.time + seconds;
}

export function computeStandings(world) {
  const entries = [
    { name: world.player.name, distance: world.player.distance, isPlayer: true, style: world.player },
    ...world.rivals.map((r) => ({ name: r.name, distance: r.distance, isPlayer: false, style: r })),
  ];
  entries.sort((a, b) => b.distance - a.distance);
  entries.forEach((entry, i) => { entry.position = i + 1; });
  world.standings = entries;
  world.position = entries.find((e) => e.isPlayer).position;
  return entries;
}

function playerSegment(world) {
  return world.track.segmentAt(world.player.distance);
}

function updatePlayer(world, input, dt) {
  const p = world.player;
  const seg = playerSegment(world);
  const speedFrac = p.speed / MAX_SPEED;
  const axes = input.axes();

  if (p.boost > 0) p.boost -= dt;
  if (p.surge > 0) p.surge -= dt;
  if (p.shake > 0) p.shake = Math.max(0, p.shake - dt * 2.2);

  // Item roulette: the slot spins, then the item is ready to fire.
  if (p.pendingItem) {
    p.itemAge += dt;
    if (p.itemAge >= ROULETTE_TIME) {
      p.item = p.pendingItem;
      p.pendingItem = null;
      world.events.push({ type: 'itemReady' });
    }
  }
  if (input.consume('item')) {
    const line = useItem(world);
    if (line) setBanner(world, line, 1.4);
  }

  const boosting = p.boost > 0;
  const topSpeed = boosting ? BOOST_SPEED : MAX_SPEED;

  if (p.spin > 0) {
    p.spin -= dt;
    p.speed = Math.max(0, p.speed - MAX_SPEED * dt * 1.5);
    p.steerLean = Math.sin(world.time * 22) * 0.9;
  } else {
    // Steering, sharper while drifting; drift charges a mini-boost.
    const wantDrift = axes.drift && axes.steer !== 0 && speedFrac > DRIFT_MIN;
    if (wantDrift) {
      p.drifting = true;
      p.drift = Math.min(DRIFT_CHARGE_TIME * 1.6, p.drift + dt);
    } else {
      if (p.drifting && p.drift >= DRIFT_CHARGE_TIME) {
        p.boost = Math.max(p.boost, 0.85);
        world.events.push({ type: 'boost' });
        setBanner(world, 'Drift boost!', 0.9);
      }
      p.drifting = false;
      p.drift = 0;
    }
    const steerRate = (p.drifting ? DRIFT_STEER : STEER) * clamp(speedFrac * 1.6, 0.25, 1);
    p.offset += axes.steer * steerRate * dt;
    p.steerLean += ((axes.steer * (p.drifting ? 1 : 0.55)) - p.steerLean) * Math.min(1, dt * 9);

    // Curves throw the kart toward the outside verge.
    p.offset -= seg.curve * CENTRIFUGAL * speedFrac * dt * 0.62;

    // Throttle / brake / coast, with grass drag off the road.
    p.offroad = Math.abs(p.offset) > 1;
    if (axes.throttle > 0) p.speed += ACCEL * dt * (boosting ? 1.7 : 1);
    else if (axes.throttle < 0) p.speed += BRAKE * dt;
    else p.speed += DECEL * dt;
    if (p.offroad && p.speed > OFFROAD_MAX) p.speed += OFFROAD_DECEL * dt;
    if (p.drifting) p.speed -= MAX_SPEED * 0.045 * dt;
    p.speed = clamp(p.speed, 0, topSpeed);
    if (!boosting && p.speed > MAX_SPEED) {
      p.speed = Math.max(MAX_SPEED, p.speed - MAX_SPEED * dt * 0.8);
    }
  }

  p.offset = clamp(p.offset, -2.1, 2.1);
  const prevLap = Math.floor(p.distance / world.track.trackLength);
  p.distance += p.speed * dt;
  const newLap = Math.floor(p.distance / world.track.trackLength);

  // Crossing the line: record the lap, announce the next one.
  if (newLap > prevLap && p.distance > 0) {
    const lapTime = world.raceTime - p.lapStart;
    if (p.lap >= 1 && lapTime > 5) {
      p.lapTimes.push(lapTime);
      if (p.bestLap == null || lapTime < p.bestLap) p.bestLap = lapTime;
    }
    p.lapStart = world.raceTime;
    p.lap = newLap + 1;
    if (p.distance >= world.raceDistance && p.finishedAt == null) {
      finishRace(world);
    } else if (p.lap === TOTAL_LAPS) {
      setBanner(world, 'Final lap!', 2.2);
      world.events.push({ type: 'lap', final: true });
    } else if (p.lap > 1) {
      setBanner(world, `Lap ${p.lap} of ${TOTAL_LAPS}`, 1.8);
      world.events.push({ type: 'lap', final: false });
    }
  }
}

function finishRace(world) {
  const p = world.player;
  p.finishedAt = world.raceTime;
  world.phase = 'finish';
  computeStandings(world);
  world.events.push({ type: 'finish', position: world.position });
  // Confetti over the gantry, in lantern colours.
  const colours = ['#ffc857', '#ff7b54', '#2ec4b6', '#ef476f', '#f4ead2'];
  for (let i = 0; i < 160; i++) {
    world.confetti.push({
      x: world.rng.next(), y: -world.rng.next() * 0.5,
      vx: (world.rng.next() - 0.5) * 0.08, vy: 0.12 + world.rng.next() * 0.22,
      size: 4 + world.rng.next() * 6, rot: world.rng.next() * 6.28,
      vr: (world.rng.next() - 0.5) * 7,
      colour: colours[i % colours.length],
    });
  }
}

function updatePickups(world) {
  const p = world.player;
  const seg = playerSegment(world);
  for (const pickup of seg.pickups) {
    if (pickup.taken) {
      if (pickup.respawnAt && world.raceTime >= pickup.respawnAt && pickup.kind !== 'slick') {
        pickup.taken = false;
      }
      continue;
    }
    if (Math.abs(pickup.offset - p.offset) > 0.36) continue;
    if (pickup.kind === 'box') {
      if (p.item || p.pendingItem) continue; // hands full: leave it
      pickup.taken = true;
      pickup.respawnAt = world.raceTime + 6;
      p.pendingItem = rollItem(world.position, world.rng);
      p.itemAge = 0;
      world.events.push({ type: 'pickup' });
    } else if (pickup.kind === 'coin') {
      pickup.taken = true;
      pickup.respawnAt = world.raceTime + 60;
      p.coins++;
      world.events.push({ type: 'coin' });
      if (p.coins % 10 === 0) setBanner(world, `${p.coins} coins — nice line!`, 1.2);
    } else if (pickup.kind === 'pad') {
      if (p.boost < 0.7) {
        p.boost = Math.max(p.boost, 0.95);
        world.events.push({ type: 'pad' });
      }
    } else if (pickup.kind === 'slick' && pickup.owner !== 'player') {
      pickup.taken = true;
      if (p.shield) {
        p.shield = false;
        setBanner(world, 'Bubble Guard saved you!', 1.4);
        world.events.push({ type: 'shieldPop' });
      } else if (p.surge <= 0 && p.spin <= 0) {
        p.spin = 1.4;
        p.shake = 1;
        setBanner(world, 'You hit a slick!', 1.4);
        world.events.push({ type: 'spin' });
      }
    }
  }
  // Boxes and coins respawn even when nobody is standing on them.
  for (const s of world.track.segments) {
    for (const pickup of s.pickups) {
      if (pickup.taken && pickup.respawnAt && world.raceTime >= pickup.respawnAt && pickup.kind !== 'slick') {
        pickup.taken = false;
      }
    }
  }
}

function updateCollisions(world) {
  const p = world.player;
  const seg = playerSegment(world);
  for (const rival of seg.karts) {
    if (Math.abs(rival.offset - p.offset) > 0.44) continue;
    const closing = p.speed - rival.speed;
    if (p.surge > 0 || (p.shield && closing > 0)) {
      // Glowing or bubbled: the rival takes the spin, not you.
      if (rival.spin <= 0) {
        rival.spin = 1.6;
        rival.speed *= 0.35;
        if (p.shield && p.surge <= 0) p.shield = false;
        setBanner(world, `${rival.name} spins out!`, 1.4);
        world.events.push({ type: 'rivalSpin', name: rival.name });
      }
    } else if (closing > 600) {
      p.speed = rival.speed * 0.82;
      p.shake = Math.min(1, closing / 7000);
      p.offset += (p.offset < rival.offset ? -0.16 : 0.16);
      world.events.push({ type: 'bump' });
    } else if (closing < -600) {
      // A rival rear-ends the player: a nudge, not a spin.
      p.speed = Math.min(MAX_SPEED, p.speed + 500);
      p.shake = Math.max(p.shake, 0.35);
      world.events.push({ type: 'bump' });
    }
  }
}

export function updateWorld(world, input, dt) {
  world.time += dt;
  world.events.length = 0;

  if (input.consume('restart') && world.phase !== 'title') {
    startCountdown(world);
    return;
  }

  if (world.phase === 'title') {
    // Slow parade lap behind the title card.
    world.player.distance += MAX_SPEED * 0.32 * dt;
    world.player.speed = MAX_SPEED * 0.32;
    world.player.offset = Math.sin(world.time * 0.35) * 0.35;
    for (const rival of world.rivals) {
      rival.distance = world.player.distance + 900 + rival.id * 650;
      rival.offset = Math.sin(world.time * 0.5 + rival.id * 1.7) * 0.55;
      rival.speed = MAX_SPEED * 0.32;
    }
    indexRivals(world);
    if (input.consume('confirm') || input.consume('item')) {
      world.events.push({ type: 'start' });
      startCountdown(world);
    }
    return;
  }

  if (world.phase === 'countdown') {
    world.countdown -= dt;
    const stage = Math.ceil(world.countdown - 0.6);
    if (stage < world.countStage && stage >= 0) {
      world.countStage = stage;
      world.events.push({ type: 'count', stage });
    }
    // Revving on the grid: karts shiver, nobody moves.
    const axes = input.axes();
    world.player.steerLean = axes.steer * 0.2;
    if (world.countdown <= 0.6) {
      world.phase = 'race';
      world.raceTime = 0;
      world.player.lapStart = 0;
      // A clean launch if you were holding the throttle at GO.
      if (axes.throttle > 0) world.player.boost = Math.max(world.player.boost, 0.55);
      setBanner(world, 'GO!', 1.1);
    }
    indexRivals(world);
    return;
  }

  if (world.phase === 'race' || world.phase === 'finish') {
    if (world.phase === 'race') world.raceTime += dt;
    updatePlayer(world, input, dt);
    updateRivals(world, dt);
    updatePickups(world);
    updateCollisions(world);
    computeStandings(world);
    indexRivals(world);
    for (const c of world.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > 1.05) { c.y = -0.05; c.x = world.rng.next(); }
    }
    if (world.phase === 'finish' && input.consume('confirm')) {
      world.events.push({ type: 'start' });
      startCountdown(world);
    }
  }
}

// How far through the current lap the player is, 0..1 (minimap dot).
export function lapFraction(distance, track) {
  return wrapZ(distance, track.trackLength) / track.trackLength;
}

export { SEG_LEN };
