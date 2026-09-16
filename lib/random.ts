export function hash2(x: number, y: number, seed = 0) {
  const value = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
  return value - Math.floor(value)
}

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

/** Deterministic stand-in for Math.random, so a seeded composition can be replayed exactly. */
export function createSeededRandom(seed: number) {
  let channel = 0
  return () => hash2(seed, (channel += 1), 971)
}
