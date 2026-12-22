// shots.js — deterministic screenshot presets (?shot=grid|pack|boost|finish).
// Each preset puts the real game into a real mid-race state: the grid
// under the gantry, a charge through the pack toward the item boxes, a
// rocket boost past rivals, and the finish-line celebration. They are
// also handy for eyeballing the game without driving a whole race.

import { MAX_SPEED, TOTAL_LAPS } from './config.js';
import { computeStandings } from './world.js';
import { indexRivals } from './karts.js';

function settle(world) {
  computeStandings(world);
  indexRivals(world);
  world.banner = '';
  world.bannerUntil = 0;
}

// The eight-kart grid under the gantry, countdown lanterns lit.
function shotGrid(world) {
  world.phase = 'countdown';
  world.countdown = 2.55;
  world.raceTime = 0;
  world.player.speed = 0;
  settle(world);
}

// Mid-pack on lap 2, item boxes ahead, a bubble in hand.
function shotPack(world) {
  const track = world.track;
  world.phase = 'race';
  world.raceTime = 38.4;
  const base = track.trackLength * 1.078;
  world.player.distance = base;
  world.player.offset = -0.18;
  world.player.speed = MAX_SPEED * 0.94;
  world.player.lap = 2;
  world.player.coins = 14;
  world.player.bestLap = 29.8;
  world.player.item = 'bubble';
  const gaps = [1950, 1280, 660, 190, -430, -1200, -2150];
  const lanes = [0.42, -0.5, 0.15, -0.62, 0.55, -0.3, 0.3];
  world.rivals.forEach((rival, i) => {
    rival.distance = base + gaps[i];
    rival.offset = lanes[i];
    rival.laneTarget = lanes[i];
    rival.speed = MAX_SPEED * rival.pace;
  });
  settle(world);
}

// Rocket lit on the final lap, rivals in reach, speed lines flying.
function shotBoost(world) {
  const track = world.track;
  world.phase = 'race';
  world.raceTime = 74.7;
  const base = track.trackLength * 2.62;
  world.player.distance = base;
  world.player.offset = 0.22;
  world.player.speed = MAX_SPEED * 1.24;
  world.player.boost = 1.4;
  world.player.lap = TOTAL_LAPS;
  world.player.coins = 27;
  world.player.bestLap = 28.9;
  world.player.item = null;
  const gaps = [1250, 620, 330, -560, -1450, -2350, -3350];
  const lanes = [-0.45, 0.55, -0.58, 0.62, -0.55, 0.25, -0.35];
  world.rivals.forEach((rival, i) => {
    rival.distance = base + gaps[i];
    rival.offset = lanes[i];
    rival.laneTarget = lanes[i];
    rival.speed = MAX_SPEED * rival.pace;
    if (i === 2) rival.boost = 1.2;
  });
  settle(world);
  world.banner = 'Ember Rocket!';
  world.bannerUntil = world.time + 99;
}

// Across the line first: confetti, results card, standings.
function shotFinish(world) {
  const track = world.track;
  world.phase = 'finish';
  world.raceTime = 87.4;
  const base = world.raceDistance + 900;
  world.player.distance = base;
  world.player.offset = 0.05;
  world.player.speed = MAX_SPEED * 0.55;
  world.player.lap = TOTAL_LAPS;
  world.player.coins = 34;
  world.player.bestLap = 28.4;
  world.player.finishedAt = 87.4;
  world.player.lapTimes = [30.1, 28.9, 28.4];
  const gaps = [-8400, -16200, -26100, -37800, -49600, -64800, -81300];
  const lanes = [-0.5, 0.45, -0.25, 0.6, -0.6, 0.3, -0.4];
  world.rivals.forEach((rival, i) => {
    rival.distance = base + gaps[i];
    rival.offset = lanes[i];
    rival.laneTarget = lanes[i];
    rival.speed = MAX_SPEED * rival.pace * 0.8;
  });
  const colours = ['#ffc857', '#ff7b54', '#2ec4b6', '#ef476f', '#f4ead2'];
  world.confetti = [];
  for (let i = 0; i < 170; i++) {
    world.confetti.push({
      x: world.rng.next(), y: world.rng.next() * 0.95,
      vx: 0, vy: 0.15, size: 4 + world.rng.next() * 6,
      rot: world.rng.next() * 6.28, vr: 2,
      colour: colours[i % colours.length],
    });
  }
  settle(world);
  void track;
}

const PRESETS = {
  grid: shotGrid,
  pack: shotPack,
  boost: shotBoost,
  finish: shotFinish,
};

export function applyShot(world, name) {
  const preset = PRESETS[name];
  if (!preset) return false;
  world.time = 12.5; // a fixed animation phase for every capture
  preset(world);
  return true;
}
