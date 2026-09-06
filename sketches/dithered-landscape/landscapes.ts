import { fbm, valueNoise, mix } from "@/lib/noise"
import { clamp, hash2 } from "@/lib/random"
import { getPreset } from "@/lib/presets"
import type { HeightFunction } from "@/lib/heightfield"
import type { AccentProfile } from "./accents"

const reliefByName: Record<string, number> = {
  low: 0.66,
  normal: 1,
  high: 1.34,
}

const contrastByName: Record<string, number> = {
  soft: 0.78,
  normal: 1,
  hard: 1.28,
}

const horizonByName: Record<string, number> = {
  high: 0.19,
  middle: 0.25,
  low: 0.31,
}

const viewByName: Record<string, number> = {
  close: 0.84,
  normal: 1.02,
  wide: 1.24,
}

type LandscapeDefinition = {
  focalShift: number
  composition?: { horizon: number[]; view: number[]; relief: number[] }
  createHeight: (seed: number, relief: number) => HeightFunction
  accent: AccentProfile
}

export const landscapes = {
  ridges: {
    focalShift: 0.075,
    createHeight: createRidges,
    accent: { scale: 0.65, stretch: 0.9 },
  },
  dunes: {
    focalShift: 0.035,
    createHeight: createDunes,
    accent: { scale: 0.46, stretch: 0.4 },
  },
  faults: {
    focalShift: 0.055,
    createHeight: createFaults,
    accent: { scale: 0.8, stretch: 0.72 },
  },
  canyon: {
    focalShift: 0.025,
    composition: { horizon: [0.22, 0.25, 0.28], view: [1, 1.12, 1.2], relief: [0.9, 1.05, 1.2] },
    createHeight: createCanyon,
    accent: { scale: 0.6, stretch: 0.45 },
  },
  caldera: {
    focalShift: 0.045,
    composition: { horizon: [0.2, 0.23, 0.26], view: [1.04, 1.14, 1.24], relief: [0.94, 1.06, 1.18] },
    createHeight: createCaldera,
    accent: { scale: 0.72, stretch: 0.9 },
  },
} satisfies Record<string, LandscapeDefinition>

export type LandscapeName = keyof typeof landscapes
export const landscapeNames = Object.keys(landscapes) as LandscapeName[]
export function resolveLandscape(name: string): LandscapeName {
  return Object.hasOwn(landscapes, name) ? (name as LandscapeName) : "ridges"
}

function createDunes(seed: number, relief: number): HeightFunction {
  const focalMass = createFocalMass(seed, 5.5, 9)
  return (x, z) => {
    const drift = valueNoise(x * 0.16 + z * 0.045, z * 0.16, seed + 11)
    const dune = Math.sin(x * 0.62 + drift * 3.2) * 0.5 + 0.5
    return -0.5 + (dune * 0.46 + fbm(x * 0.2, z * 0.16, seed + 29) * 0.42 + focalMass(x, z) * 0.16) * relief
  }
}

function createFaults(seed: number, relief: number): HeightFunction {
  const focalMass = createFocalMass(seed, 3.2, 13)
  return (x, z) => {
    const warp = fbm(x * 0.1, z * 0.08, seed + 47) - 0.5
    const plates = Math.abs(valueNoise(x * 0.23 + warp * 0.7, z * 0.18, seed + 71) * 2 - 1)
    const shelves = Math.floor(plates * 6) / 6
    return -0.48 + (shelves * 0.78 + fbm(x * 0.42, z * 0.35, seed + 89) * 0.18 + focalMass(x, z) * 0.24) * relief
  }
}

function createRidges(seed: number, relief: number): HeightFunction {
  const focalMass = createFocalMass(seed, 3.2, 9)
  return (x, z) => {
    const mass = fbm(x * 0.11, z * 0.075, seed)
    const warp = fbm(x * 0.16, z * 0.12, seed + 101) - 0.5
    const ridge = 1 - Math.abs(valueNoise(x * 0.34 + warp, z * 0.13, seed + 131) * 2 - 1)
    const detail = fbm(x * 0.5, z * 0.38, seed + 173)
    return -0.58 + (mass * 0.6 + ridge ** 3 * 0.58 + detail * 0.12 + focalMass(x, z) * 0.34) * relief
  }
}

function createFocalMass(seed: number, width: number, depth: number): HeightFunction {
  const focalX = mix(-1.8, 1.8, hash2(seed, 19, 307))
  const focalZ = mix(1.8, 5.2, hash2(seed, 23, 311))
  return (x, z) => {
    const dx = x - focalX
    const dz = z - focalZ
    return Math.exp(-(dx * dx) / width - (dz * dz) / depth)
  }
}

export function deriveComposition(seed: number, landscape: LandscapeName) {
  const horizon = seededItem(Object.keys(horizonByName), seed, 11)
  const view = seededItem(Object.keys(viewByName), seed, 23)
  const relief = seededItem(Object.keys(reliefByName), seed, 37)
  const contrast = seededItem(Object.keys(contrastByName), seed, 53)
  const focalDirection = hash2(seed, 29, 317) < 0.5 ? -1 : 1
  const definition: LandscapeDefinition = landscapes[landscape]
  const landscapeShift = definition.focalShift
  const profile = definition.composition

  return {
    horizon: profile ? seededItem(profile.horizon, seed, 11) : getPreset(horizonByName, horizon),
    view: profile ? seededItem(profile.view, seed, 23) : getPreset(viewByName, view),
    relief: profile ? seededItem(profile.relief, seed, 37) : getPreset(reliefByName, relief),
    contrast: getPreset(contrastByName, contrast),
    focalShift: focalDirection * mix(landscapeShift * 0.45, landscapeShift, hash2(seed, 31, 331)),
  }
}

function seededItem<T>(items: T[], seed: number, channel: number) {
  return items[Math.floor(hash2(seed, channel, 97) * items.length)]
}

function createCanyon(seed: number, relief: number): HeightFunction {
  const bend = hash2(seed, 61, 401) * Math.PI * 2
  const direction = hash2(seed, 67, 409) < 0.5 ? -1 : 1
  return (x, z) => {
    const center = direction * (Math.sin(z * 0.46 + bend) * 0.65 + Math.sin(z * 0.19 + bend) * 0.35)
    const width = mix(0.62, 1.18, clamp((z + 3.4) / 12, 0, 1))
    const bank = Math.abs(x - center) / width
    const wall = 1 - Math.exp(-Math.pow(bank, 5))
    const erosion = fbm(x * 0.48, z * 0.3, seed + 419)
    const strata = Math.sin(wall * 24 + erosion * 1.2) * 0.018 * wall
    return -0.7 + (wall * 0.94 + erosion * 0.13 + strata) * relief
  }
}

function createCaldera(seed: number, relief: number): HeightFunction {
  const centerX = mix(-0.5, 0.5, hash2(seed, 73, 431))
  const centerZ = mix(2.6, 3.4, hash2(seed, 79, 433))
  const radius = mix(2.15, 2.5, hash2(seed, 83, 439))
  const phase = hash2(seed, 89, 443) * Math.PI * 2
  return (x, z) => {
    const dx = x - centerX
    const dz = (z - centerZ) * 0.85
    const angle = Math.atan2(dz, dx)
    const ringRadius = radius + Math.sin(angle * 3 + phase) * 0.16 + Math.sin(angle * 5 - phase) * 0.09
    const distance = Math.hypot(dx, dz)
    const ring = Math.exp(-Math.pow((distance - ringRadius) / 0.58, 2))
    // Lower the near rim so the basin stays legible from the fixed camera.
    const opening = 1 - 0.48 * Math.exp(-Math.pow((angle + Math.PI / 2) / 0.65, 2))
    const basin = Math.exp(-Math.pow(distance / (radius * 0.78), 4))
    const erosion = fbm(x * 0.42, z * 0.34, seed + 449)
    return -0.4 + (ring * opening * 0.9 - basin * 0.2 + erosion * 0.14) * relief
  }
}
