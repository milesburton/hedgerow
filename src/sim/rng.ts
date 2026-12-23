/** Mulberry32: a small, fast, seedable generator. The state is a 32-bit integer kept in the game state. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}

/** Draws `count` numbers in [0, 1). */
export function draws(state: number, count: number): { values: number[]; state: number } {
  const values: number[] = [];
  let current = state;
  for (let i = 0; i < count; i++) {
    const r = nextRandom(current);
    values.push(r.value);
    current = r.state;
  }
  return { values, state: current };
}
