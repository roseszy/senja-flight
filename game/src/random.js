// Senja Flight — deterministic randomness.
// mulberry32 plus a small value-noise field, so the island, palms and clouds
// are the same on every load and every screenshot run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

// 2D value noise in [-1, 1], one octave. Coordinates are in world metres.
export function valueNoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  const ux = smooth(fx);
  const uz = smooth(fz);
  const top = a + (b - a) * ux;
  const bottom = c + (d - c) * ux;
  return top + (bottom - top) * uz;
}

// Fractal noise: three octaves, amplitude falling off, for rolling hills.
export function fbm(x, z, seed) {
  let sum = 0;
  let amp = 1;
  let freq = 1 / 260;
  for (let octave = 0; octave < 3; octave += 1) {
    sum += valueNoise(x * freq, z * freq, seed + octave * 101) * amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum;
}
