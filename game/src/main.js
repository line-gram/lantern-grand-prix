// main.js — boots Lantern Grand Prix: canvas, input, audio, the fixed-
// timestep loop, and the translation of world events into sounds.
// Screenshot presets (?shot=grid|pack|boost|finish&seed=N) freeze a
// deterministic race state for the dossier captures.

import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld } from './world.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261222);
const shot = params.get('shot');

const rng = makeRng(seed);
const world = createWorld(rng);
const input = createInput(canvas);
const audio = createAudio();
const frozen = shot ? applyShot(world, shot) : false;

// Any first interaction unlocks WebAudio (browser autoplay rules).
for (const eventName of ['keydown', 'pointerdown']) {
  window.addEventListener(eventName, () => audio.unlock(), { passive: true });
}

function playEvents() {
  for (const event of world.events) {
    switch (event.type) {
      case 'count': audio.countBeep(event.stage === 0); break;
      case 'pickup': audio.pickup(); break;
      case 'coin': audio.coin(); break;
      case 'itemReady': audio.itemReady(); break;
      case 'boost': case 'surge': audio.boost(); break;
      case 'pad': audio.pad(); break;
      case 'bump': audio.bump(); break;
      case 'spin': case 'rivalSpin': audio.spin(); break;
      case 'shield': case 'shieldPop': audio.shield(); break;
      case 'slick': audio.slick(); break;
      case 'lap': audio.lap(event.final); break;
      case 'finish': audio.fanfare(); break;
      case 'start': audio.unlock(); break;
    }
  }
}

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - last) / 1000;
  last = now;
  if (elapsed > 0.25) elapsed = 0.25; // tab-switch hiccup, not slow motion

  if (input.consume('mute')) audio.toggleMute();
  if (input.consume('pause') && (world.phase === 'race' || world.phase === 'countdown')) {
    world.paused = !world.paused;
  }

  if (frozen) {
    // Screenshot mode: hold the preset state, keep lanterns swaying.
    world.time += elapsed;
    render(ctx, world);
    input.endFrame();
    return;
  }

  if (!world.paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      updateWorld(world, input, STEP);
      playEvents();
      accumulator -= STEP;
    }
  }
  const speedFrac = world.player.speed / 12600;
  audio.update(elapsed, speedFrac, world.phase === 'race' && !world.paused);
  render(ctx, world);
  input.endFrame();
}

requestAnimationFrame(frame);
