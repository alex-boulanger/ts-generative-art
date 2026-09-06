import { hash2 } from "./random"

export function fbm(x: number, y: number, seed = 0) {
  let value = 0
  let amplitude = 0.54
  let frequency = 1

  for (let octave = 0; octave < 4; octave++) {
    value += valueNoise(x * frequency, y * frequency, seed + octave * 37) * amplitude
    frequency *= 2.03
    amplitude *= 0.48
  }

  return value / 1.012
}

export function valueNoise(x: number, y: number, seed = 0) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = smooth(x - x0)
  const ty = smooth(y - y0)
  const a = hash2(x0, y0, seed)
  const b = hash2(x0 + 1, y0, seed)
  const c = hash2(x0, y0 + 1, seed)
  const d = hash2(x0 + 1, y0 + 1, seed)

  return mix(mix(a, b, tx), mix(c, d, tx), ty)
}

export function smooth(value: number) {
  return value * value * (3 - 2 * value)
}

export function mix(a: number, b: number, amount: number) {
  return a + (b - a) * amount
}

export function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor
}
