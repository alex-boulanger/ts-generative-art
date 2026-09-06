import type { TerrainSample } from "@/lib/heightfield"
import { fbm, mix, smooth, valueNoise } from "@/lib/noise"
import { clamp, hash2 } from "@/lib/random"

export type AccentProfile = { scale: number; stretch: number }

/** Weathered pigment anchored to the land, independent of lighting and animation. */
export function createAccentField(samples: readonly TerrainSample[], seed: number, profile: AccentProfile): number[] {
  const patches = samples.map((sample) => {
    if (!sample.hit) return 0
    const { x, z, elevation } = sample
    const warpX = valueNoise(x * 0.22, z * 0.18, seed + 701) - 0.5
    const warpZ = valueNoise(x * 0.18, z * 0.22, seed + 719) - 0.5
    const u = x * profile.scale + warpX * 1.8 + elevation * 0.4
    const v = z * profile.scale * profile.stretch + warpZ * 1.5
    const mass = fbm(u, v, seed + 743)
    const fragments = valueNoise(u * 4.5, v * 4.5, seed + 751)
    return mass * 0.78 + fragments * 0.22
  })

  // Author a restrained area of pigment for every composition, including quiet dunes.
  const terrain = patches.filter((_, index) => samples[index].hit).sort((a, b) => a - b)
  if (terrain.length === 0) return patches
  const coverage = mix(0.19, 0.3, hash2(seed, 97, 761))
  const threshold = terrain[Math.floor((terrain.length - 1) * (1 - coverage))]
  const peak = terrain[Math.floor((terrain.length - 1) * 0.97)]
  const range = Math.max(0.015, peak - threshold)

  return patches.map((patch, index) => {
    const sample = samples[index]
    if (!sample.hit || patch <= threshold) return 0
    const body = smooth(clamp((patch - threshold) / range, 0, 1))
    const erosion = valueNoise(sample.x * 15, sample.z * 15, seed + 773)
    return body * mix(0.6, 1, erosion)
  })
}
