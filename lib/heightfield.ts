import { normalize, type Vec3 } from "./geometry"

export type HeightFunction = (x: number, z: number) => number
export type SampleGrid = { columns: number; rows: number; aspect: number }
export type TerrainCamera = { origin: Vec3; horizon: number; view: number; focalShift: number }

export type TerrainSample = {
  hit: boolean
  x: number
  z: number
  distance: number
  elevation: number
  normal: Vec3
  skyX: number
  skyY: number
}

/** Owns one cached grid. A new heightfield or camera gets a new sampler. */
export function createHeightfieldSampler(heightAt: HeightFunction, camera: TerrainCamera) {
  const { origin: sourceOrigin, horizon, view, focalShift } = camera
  const origin = { ...sourceOrigin }
  let cache: { grid: SampleGrid; samples: TerrainSample[] } | undefined

  return ({ columns, rows, aspect }: SampleGrid): readonly TerrainSample[] => {
    if (cache && cache.grid.columns === columns && cache.grid.rows === rows && cache.grid.aspect === aspect) {
      return cache.samples
    }
    const samples: TerrainSample[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const u = (column + 0.5) / columns
        const v = (row + 0.5) / rows
        const ray = normalize({ x: (u - 0.5 + focalShift) * aspect * view, y: horizon - v * 0.82, z: 1 })
        samples.push(traceTerrain(origin, ray, heightAt))
      }
    }
    cache = { grid: { columns, rows, aspect }, samples }
    return samples
  }
}

function traceTerrain(origin: Vec3, ray: Vec3, heightAt: HeightFunction): TerrainSample {
  let distance = 0.25
  let previousDistance = distance

  while (distance < 15) {
    const x = origin.x + ray.x * distance
    const y = origin.y + ray.y * distance
    const z = origin.z + ray.z * distance
    const elevation = heightAt(x, z)

    if (y <= elevation) {
      const refined = refineIntersection(origin, ray, previousDistance, distance, heightAt)
      const pointX = origin.x + ray.x * refined
      const pointZ = origin.z + ray.z * refined
      const pointElevation = heightAt(pointX, pointZ)

      return {
        hit: true,
        x: pointX,
        z: pointZ,
        distance: refined,
        elevation: pointElevation,
        normal: terrainNormal(pointX, pointZ, heightAt),
        skyX: ray.x,
        skyY: ray.y,
      }
    }

    previousDistance = distance
    distance += 0.055 + distance * 0.011
  }

  return {
    hit: false,
    x: 0,
    z: 0,
    distance,
    elevation: 0,
    normal: { x: 0, y: 1, z: 0 },
    skyX: ray.x,
    skyY: ray.y,
  }
}

function refineIntersection(origin: Vec3, ray: Vec3, near: number, far: number, heightAt: HeightFunction) {
  let low = near
  let high = far

  for (let i = 0; i < 5; i++) {
    const middle = (low + high) * 0.5
    const x = origin.x + ray.x * middle
    const y = origin.y + ray.y * middle
    const z = origin.z + ray.z * middle

    if (y > heightAt(x, z)) low = middle
    else high = middle
  }

  return high
}

function terrainNormal(x: number, z: number, heightAt: HeightFunction) {
  const epsilon = 0.035
  const left = heightAt(x - epsilon, z)
  const right = heightAt(x + epsilon, z)
  const back = heightAt(x, z - epsilon)
  const front = heightAt(x, z + epsilon)

  return normalize({
    x: left - right,
    y: epsilon * 2,
    z: back - front,
  })
}
