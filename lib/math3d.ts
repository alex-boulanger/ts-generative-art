import { rotateX, rotateY, rotateZ, type Vec3 } from "./geometry"
import { hash2 } from "./random"

export type Point3D = Vec3 & {
  seed: number
}

export type ProjectedPoint = {
  x: number
  y: number
  depth: number
  light: number
  seed: number
}

export function createCubePoints(grid: number) {
  const points: Point3D[] = []

  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const u = (x / (grid - 1)) * 2 - 1
        const v = (y / (grid - 1)) * 2 - 1
        const seed = hash2(face * 97 + x, y)

        if (face === 0) points.push({ x: u, y: v, z: 1, seed })
        if (face === 1) points.push({ x: u, y: v, z: -1, seed })
        if (face === 2) points.push({ x: u, y: 1, z: v, seed })
        if (face === 3) points.push({ x: u, y: -1, z: v, seed })
        if (face === 4) points.push({ x: 1, y: u, z: v, seed })
        if (face === 5) points.push({ x: -1, y: u, z: v, seed })
      }
    }
  }

  return points
}

export function projectPoint(point: Point3D, ax: number, ay: number, az: number, side: number): ProjectedPoint {
  const rotated = rotateZ(rotateY(rotateX(point, ax), ay), az)
  const distance = 4.2
  const perspective = distance / (distance - rotated.z)
  const scale = side * 0.24 * perspective
  const light = (rotated.z + 1.7) / 3.4

  return {
    x: rotated.x * scale,
    y: rotated.y * scale,
    depth: rotated.z,
    light,
    seed: point.seed,
  }
}
