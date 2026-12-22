// config.js — every tuning number and colour for Lantern Grand Prix.
// A dusk-festival kart race: eight karts, three laps, item boxes on the
// racing line, boost pads in the corners and paper lanterns overhead.

export const W = 1280;
export const H = 720;

export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip band
export const ROAD_W = 2100;          // half-width of the road in world units
export const LANES = 3;
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // 1 / tan(field-of-view / 2)
export const DRAW_DIST = 110;        // segments drawn ahead of the player
export const FOG_DENSITY = 4.2;
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const CENTRIFUGAL = 0.31;     // how hard curves push the kart out

export const MAX_SPEED = 12600;      // world units per second, flat out
export const BOOST_SPEED = 16800;    // with a rocket or a pad under you
export const OFFROAD_MAX = 4200;     // grass is not a shortcut
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKE = -MAX_SPEED / 1.1;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_DECEL = -MAX_SPEED / 1.4;
export const STEER = 2.35;           // lateral units per second at speed
export const DRIFT_STEER = 3.4;      // holding Shift turns sharper…
export const DRIFT_MIN = 0.55;       // …above this fraction of top speed
export const DRIFT_CHARGE_TIME = 0.85; // seconds of drift for a mini-boost

export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 8;         // you plus seven rivals

// The dusk palette: indigo sky, plum hills, warm lantern light.
export const PAL = {
  skyTop: '#1d1445',
  skyMid: '#4b2a72',
  skyLow: '#c65d7b',
  horizon: '#f2a65a',
  sun: '#ffd98a',
  hillFar: '#3a2566',
  hillNear: '#2a1b4e',
  grassA: '#2e6b4f',
  grassB: '#286146',
  roadA: '#4a4458',
  roadB: '#443e52',
  rumbleA: '#e8e3d8',
  rumbleB: '#c9403d',
  lane: '#f4ead2',
  startLine: '#f7f2e4',
  ink: '#1c1433',
  paper: '#fff6e3',
  gold: '#ffc857',
  lantern: '#ffb347',
  lanternHot: '#ff7b54',
  teal: '#2ec4b6',
};

// The seven rivals: name, kart colour, helmet colour, base pace (0..1 of
// the player's top speed) and how restlessly they change lanes.
export const RIVALS = [
  { name: 'Momo',  kart: '#e4572e', helm: '#ffd23f', pace: 0.965, wander: 0.55 },
  { name: 'Pippa', kart: '#2ec4b6', helm: '#ffffff', pace: 0.955, wander: 0.8 },
  { name: 'Bruno', kart: '#7b5ea7', helm: '#ffb3c1', pace: 0.945, wander: 0.4 },
  { name: 'Suki',  kart: '#ef476f', helm: '#118ab2', pace: 0.94,  wander: 0.95 },
  { name: 'Otto',  kart: '#06d6a0', helm: '#073b4c', pace: 0.93,  wander: 0.5 },
  { name: 'Wren',  kart: '#ffd166', helm: '#9d4edd', pace: 0.92,  wander: 0.7 },
  { name: 'Gus',   kart: '#4cc9f0', helm: '#f72585', pace: 0.905, wander: 0.35 },
];

export const PLAYER_STYLE = { name: 'You', kart: '#ffcf3f', helm: '#d7263d' };

// Items that come out of the glowing boxes. `weight` is rolled against
// the player's race position in items.js: leaders get defensive tools,
// the back of the pack gets rockets.
export const ITEMS = {
  rocket: { label: 'Ember Rocket', icon: 'rocket', blurb: 'A burst of festival fire. Hold on!' },
  bubble: { label: 'Bubble Guard', icon: 'bubble', blurb: 'One free bump: rivals bounce off.' },
  slick:  { label: 'Slick Jar',    icon: 'slick',  blurb: 'Drop it behind you. Sorry, Gus.' },
  surge:  { label: 'Lantern Surge', icon: 'surge', blurb: 'Glowing, untouchable, and very fast.' },
};

export const KEYS_HELP = [
  ['↑ / W', 'accelerate'],
  ['↓ / S', 'brake'],
  ['← → / A D', 'steer'],
  ['Shift', 'drift (release for a mini-boost)'],
  ['Space', 'use item'],
  ['P', 'pause'],
  ['M', 'mute'],
  ['R', 'restart race'],
];
