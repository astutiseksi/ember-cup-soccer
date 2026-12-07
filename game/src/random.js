// A tiny deterministic generator (mulberry32) so a match, a staged screenshot and a
// replay from the same seed always unfold the same way. No Math.random anywhere in
// the game: the crowd, the kickoff bounce and every AI wobble come from here.
export function makeRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) from a generator. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one entry of an array from a generator. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
