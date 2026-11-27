import { dot, normalize, type Vec3 } from "@/lib/geometry"
import { mix, positiveModulo } from "@/lib/noise"
import { palette } from "@/lib/palettes"
import { clamp, createSeededRandom, hash2 } from "@/lib/random"
import type { Sample } from "./mosaic"

type Blob = Vec3 & { rx: number; ry: number; rz: number; radius: number; pigment: Sample }

/** A smooth union of inflated forms, sampled with an orthographic camera. */
export function createBlobScene(seed: number, aspect: number, playhead = 0, motionAmount = 1) {
  const random = createSeededRandom(seed)
  const halfWidth = Math.max(1, aspect)
  const halfHeight = Math.max(1, 1 / aspect)
  const horizontal = aspect > 1.1 || (aspect > 0.9 && random() < 0.5)
  const count = 3 + Math.floor(random() * 4)
  const phase = random() * Math.PI * 2
  const bend = mix(1.8, 3.8, random())
  const blend = mix(0.22, 0.4, random())
  const hueOffset = Math.floor(random() * 4)
  const colors = Object.values(palette.color)
  const angle = positiveModulo(playhead, 1) * Math.PI * 2
  const amplitude = clamp(motionAmount, 0, 2)
  const blobs: Blob[] = Array.from({ length: count }, (_, index) => {
    const along = (index / (count - 1) - 0.5) * 2
    const across = Math.sin(along * bend + phase) * 0.48 + (random() - 0.5) * 0.18
    const radius = mix(0.46, 0.7, random())
    const rx = radius * mix(0.86, 1.2, random())
    const ry = radius * mix(0.86, 1.2, random())
    const rz = radius * mix(0.7, 1.05, random())
    const hex = colors[(index + hueOffset) % colors.length][1]
    const [red, green, blue] = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
    const motion = hash2(index, 71, seed) * Math.PI * 2
    // Integer frequencies return both position and velocity to the same loop seam.
    const driftX = Math.sin(angle + motion) - Math.sin(motion)
    const driftY = Math.cos(angle + motion) - Math.cos(motion)
    const swell = 1 + (Math.sin(angle + motion * 2) - Math.sin(motion * 2)) * 0.07 * amplitude
    return {
      x: (horizontal ? along * 0.95 : across) * halfWidth + driftX * 0.14 * amplitude,
      y: (horizontal ? across : along * 0.95) * halfHeight + driftY * 0.14 * amplitude,
      z: mix(-0.18, 0.22, random()) + Math.sin(angle * 2) * 0.08 * amplitude,
      rx: rx * swell,
      ry: ry * swell,
      rz: rz * swell,
      radius: Math.min(rx, ry, rz) * swell,
      pigment: { red, green, blue },
    }
  })
  const lightAngle = random() * Math.PI * 2
  const light = normalize({ x: Math.cos(lightAngle), y: Math.sin(lightAngle), z: mix(0.75, 1.3, random()) })
  const halfway = normalize({ x: light.x, y: light.y, z: light.z + 1 })

  function distance(x: number, y: number, z: number) {
    let result = Number.POSITIVE_INFINITY
    for (const blob of blobs) {
      const next = blobDistance(blob, x, y, z)
      const overlap = Math.max(blend - Math.abs(result - next), 0) / blend
      result = Math.min(result, next) - (overlap * overlap * blend) / 4
    }
    return result
  }

  return {
    sample(u: number, v: number): Sample {
      const x = (u * 2 - 1) * halfWidth
      const y = (1 - v * 2) * halfHeight
      let z = 1.6
      let hit = false
      for (let step = 0; step < 80 && z > -1.6; step++) {
        const gap = distance(x, y, z)
        if (gap < 0.002) {
          hit = true
          break
        }
        z -= Math.max(0.002, gap * 0.9)
      }
      if (!hit) return { red: 0.94, green: 0.94, blue: 0.94 }

      const epsilon = 0.003
      const normal = normalize({
        x: distance(x + epsilon, y, z) - distance(x - epsilon, y, z),
        y: distance(x, y + epsilon, z) - distance(x, y - epsilon, z),
        z: distance(x, y, z + epsilon) - distance(x, y, z - epsilon),
      })
      // Concave joins darken gently, making merged forms readable in coarse cells.
      let occlusion = 0
      for (const reach of [0.15, 0.3, 0.5]) {
        const clearance = distance(x + normal.x * reach, y + normal.y * reach, z + normal.z * reach)
        occlusion += Math.max(0, reach - clearance) / reach
      }
      const ambient = clamp(1 - occlusion * 0.42, 0.3, 1)
      const diffuse = Math.max(0, dot(normal, light))
      const highlight = Math.pow(Math.max(0, dot(normal, halfway)), 28) * 0.32
      const rim = Math.pow(1 - Math.max(0, normal.z), 3) * 0.08
      const shade = clamp((0.09 + diffuse * 0.72) * ambient + highlight + rim, 0.04, 0.98)

      let weight = 0
      const pigment = { red: 0, green: 0, blue: 0 }
      for (const blob of blobs) {
        const influence = Math.exp(-blobDistance(blob, x, y, z) / blend)
        weight += influence
        pigment.red += blob.pigment.red * influence
        pigment.green += blob.pigment.green * influence
        pigment.blue += blob.pigment.blue * influence
      }
      pigment.red /= weight
      pigment.green /= weight
      pigment.blue /= weight
      const brightness = pigment.red * 0.2126 + pigment.green * 0.7152 + pigment.blue * 0.0722
      const tint = 0.42 * (1 - highlight)
      return {
        red: clamp(shade + (pigment.red - brightness) * tint, 0, 1),
        green: clamp(shade + (pigment.green - brightness) * tint, 0, 1),
        blue: clamp(shade + (pigment.blue - brightness) * tint, 0, 1),
      }
    },
  }
}

/** Scaling by the shortest radius keeps marching steps conservative. */
function blobDistance(blob: Blob, x: number, y: number, z: number) {
  return (Math.hypot((x - blob.x) / blob.rx, (y - blob.y) / blob.ry, (z - blob.z) / blob.rz) - 1) * blob.radius
}
