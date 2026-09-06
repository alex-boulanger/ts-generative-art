import { dot, normalize, type Vec3 } from "@/lib/geometry"
import { createHeightfieldSampler, type SampleGrid, type TerrainSample } from "@/lib/heightfield"
import type { MarkFrame } from "@/lib/marks"
import { fbm, positiveModulo } from "@/lib/noise"
import { clamp } from "@/lib/random"
import { createAccentField } from "./accents"
import { deriveComposition, landscapes, type LandscapeName } from "./landscapes"

const tau = Math.PI * 2

/** Geometry and pigment are cached; only lighting and density change during the loop. */
export function createLandscapeScene(landscape: LandscapeName, seed: number) {
  const composition = deriveComposition(seed, landscape)
  const sampleGrid = createHeightfieldSampler(landscapes[landscape].createHeight(seed, composition.relief), {
    origin: { x: 0, y: 1.72, z: -3.4 },
    ...composition,
  })

  let accentCache: { samples: readonly TerrainSample[]; values: number[] } | undefined

  return {
    prepareFrame(grid: SampleGrid, playhead: number, lightOnDark = false): MarkFrame {
      const samples = sampleGrid(grid)
      const phase = positiveModulo(playhead, 1)
      const lightAngle = phase * tau - 0.35
      const light = normalize({ x: Math.cos(lightAngle), y: 0.78, z: Math.sin(lightAngle) })
      const luminance = shadeSamples(samples, light, phase, seed)
      const density = luminance.map((value) => {
        const contrasted = clamp(0.5 + (value - 0.5) * composition.contrast, 0, 1)
        return lightOnDark ? contrasted : 1 - contrasted
      })
      if (accentCache?.samples !== samples) {
        accentCache = { samples, values: createAccentField(samples, seed, landscapes[landscape].accent) }
      }
      const accents = accentCache.values
      return { samples, density, accents, columns: grid.columns, rows: grid.rows }
    },
  }
}

function shadeSamples(samples: readonly TerrainSample[], light: Vec3, playhead: number, seed: number) {
  return samples.map((sample) => {
    if (!sample.hit) {
      const cloudPhase = playhead * tau
      const cloud = fbm(
        sample.skyX * 2.4 + Math.cos(cloudPhase) * 0.25,
        sample.skyY * 3.2 + Math.sin(cloudPhase) * 0.18,
        seed + 211,
      )
      return clamp(0.94 + sample.skyY * 0.07 - cloud * 0.035, 0, 1)
    }

    const diffuseLight = Math.max(0, dot(sample.normal, light))
    const backLight = Math.max(0, dot(sample.normal, { x: -light.x, y: 0.2, z: -light.z }))
    const fog = clamp((sample.distance - 2.8) / 10, 0, 0.68)
    const contour = Math.abs((sample.elevation * 9 - sample.distance * 0.08) % 1)
    const contourInk = contour < 0.075 ? 0.2 : 0
    const lit = 0.08 + diffuseLight * 0.67 + backLight * 0.1 - contourInk

    return clamp(lit * (1 - fog) + 0.82 * fog, 0.02, 0.96)
  })
}
