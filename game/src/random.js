// random.js — a tiny seeded generator so screenshot presets and the
// track layout are identical on every load, while races still vary.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return {
    next() {
      // xorshift32: fast, deterministic, good enough for lane choices.
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    int(lo, hi) { return Math.floor(this.range(lo, hi + 1)); },
    pick(list) { return list[Math.floor(this.next() * list.length)]; },
    chance(p) { return this.next() < p; },
  };
}

// Small deterministic hash of an integer, for per-segment decoration
// that must not change between frames (lantern colours, tree shapes).
export function hash01(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 15;
  x = (x * 2246822519) >>> 0;
  x ^= x >> 13;
  return (x >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

// Wrap a distance into [0, trackLength) so laps share one segment list.
export function wrapZ(z, trackLength) {
  let r = z % trackLength;
  if (r < 0) r += trackLength;
  return r;
}

// Shortest signed gap from `a` to `b` on a looped track.
export function loopGap(a, b, trackLength) {
  let d = wrapZ(b - a, trackLength);
  if (d > trackLength / 2) d -= trackLength;
  return d;
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}
