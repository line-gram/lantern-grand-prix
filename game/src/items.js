// items.js — what comes out of the glowing boxes, and what it does.
// The roll depends on race position, the kart-racer tradition: the
// leader defends, the tail gets fireworks. Effects are timers and
// flags on the player that world.js and render.js read.

import { ITEMS } from './config.js';

// Weights per position band: [rocket, bubble, slick, surge].
const TABLE = [
  [0.10, 0.45, 0.42, 0.03], // 1st: guard the lead
  [0.30, 0.30, 0.32, 0.08], // 2nd–3rd
  [0.45, 0.18, 0.22, 0.15], // 4th–6th
  [0.52, 0.08, 0.10, 0.30], // 7th–8th: catch-up fireworks
];
const ORDER = ['rocket', 'bubble', 'slick', 'surge'];

export function rollItem(position, rng) {
  const band = position <= 1 ? 0 : position <= 3 ? 1 : position <= 6 ? 2 : 3;
  const weights = TABLE[band];
  let roll = rng.next();
  for (let i = 0; i < ORDER.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ORDER[i];
  }
  return 'rocket';
}

export function itemLabel(key) {
  return key ? ITEMS[key].label : '';
}

// Fire the held item. Returns a short banner line for the HUD, or null
// when there is nothing to fire.
export function useItem(world) {
  const player = world.player;
  const key = player.item;
  if (!key) return null;
  player.item = null;
  player.itemAge = 0;
  switch (key) {
    case 'rocket':
      player.boost = Math.max(player.boost, 1.8);
      world.events.push({ type: 'boost', strong: true });
      return 'Ember Rocket!';
    case 'bubble':
      player.shield = true;
      world.events.push({ type: 'shield' });
      return 'Bubble Guard up';
    case 'slick': {
      // Drop the jar a kart-length behind, on the player's line.
      const seg = world.track.segmentAt(player.distance - 420);
      seg.pickups.push({
        kind: 'slick', offset: player.offset, taken: false,
        respawnAt: 0, owner: 'player',
      });
      world.events.push({ type: 'slick' });
      return 'Slick dropped!';
    }
    case 'surge':
      player.surge = Math.max(player.surge, 4.2);
      player.boost = Math.max(player.boost, 4.2);
      world.events.push({ type: 'surge' });
      return 'Lantern Surge!';
    default:
      return null;
  }
}

// Roulette timing: the slot spins through icons for a beat after a
// pickup before settling, so grabbing a box feels like a draw.
export const ROULETTE_TIME = 0.85;
export function rouletteIcon(age, rngSeed) {
  const step = Math.floor(age * 14 + rngSeed * 10);
  return ORDER[step % ORDER.length];
}
