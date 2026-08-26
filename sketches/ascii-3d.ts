import type { Props, Rendering, Update } from "@fragment/types"

import { fillCenteredRect } from "@/lib/canvas"
import {
  cross,
  distanceToPolygonEdge,
  dot,
  getGridBounds,
  insidePolygon,
  normalize,
  projectPerspective,
  rotateX,
  rotateY,
  rotateZ,
  subtract,
  type Vec2,
  type Vec3,
} from "@/lib/geometry"
import { getColor } from "@/lib/palettes"
import { getPreset } from "@/lib/presets"
import { clamp, hash2 } from "@/lib/random"

const loopDuration = 5
const tau = Math.PI * 2
const distance = 4.6

const speedByName: Record<string, number> = {
  still: 0,
  slow: 1,
  normal: 2,
  fast: 3,
}

const cellByName: Record<string, number> = {
  coarse: 0.038,
  medium: 0.029,
  fine: 0.022,
}

const densityByName: Record<string, number> = {
  sparse: 0.78,
  normal: 1,
  dense: 1.16,
}

const accentByName: Record<string, number> = {
  low: 0.55,
  normal: 1,
  high: 1.5,
}

type Face = {
  id: number
  vertices: [number, number, number, number]
  blueBias: number
  density: number
}

type ProjectedVertex = Vec2 & {
  world: Vec3
}

type Tile = {
  col: number
  row: number
  x: number
  y: number
  depth: number
  shade: number
  edge: boolean
  blueBias: number
  seed: number
}

const cube: Vec3[] = [
  { x: -1, y: -1, z: -1 },
  { x: 1, y: -1, z: -1 },
  { x: 1, y: 1, z: -1 },
  { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 },
  { x: 1, y: -1, z: 1 },
  { x: 1, y: 1, z: 1 },
  { x: -1, y: 1, z: 1 },
]

const faces: Face[] = [
  { id: 0, vertices: [4, 5, 6, 7], blueBias: 0.1, density: 0.95 },
  { id: 1, vertices: [1, 0, 3, 2], blueBias: 0.18, density: 0.78 },
  { id: 2, vertices: [5, 1, 2, 6], blueBias: 0.42, density: 0.84 },
  { id: 3, vertices: [0, 4, 7, 3], blueBias: 0.26, density: 0.82 },
  { id: 4, vertices: [0, 1, 5, 4], blueBias: 0.08, density: 0.72 },
  { id: 5, vertices: [7, 6, 2, 3], blueBias: 0.62, density: 0.86 },
]

const light = normalize({ x: -0.35, y: -0.7, z: 0.9 })
const black = getColor("black")

export let props = {
  accent: {
    value: "blue",
    params: { options: ["blue", "red", "orange", "green"] },
  },
  background: {
    value: "white",
    params: { options: ["white", "black", "blue", "red", "orange", "green"] },
  },
  speed: {
    value: "normal",
    params: { options: ["still", "slow", "normal", "fast"] },
  },
  symbols: {
    value: "mixed",
    params: { options: ["mixed", "blocks", "binary", "linework"] },
  },
  resolution: {
    value: "medium",
    params: { options: ["coarse", "medium", "fine"] },
  },
  density: {
    value: "normal",
    params: { options: ["sparse", "normal", "dense"] },
  },
  accentAmount: {
    value: "normal",
    params: { options: ["low", "normal", "high"] },
  },
} satisfies Props

export const update: Update<"2d"> = ({ context, width, height, pixelRatio, time, playhead }) => {
  const w = width * pixelRatio
  const h = height * pixelRatio
  const side = Math.min(w, h)
  const cycles = getPreset(speedByName, String(props.speed.value))
  const motion = playhead ?? ((time / 1000) % loopDuration) / loopDuration
  const angle = motion * tau * cycles
  const cell = Math.max(8, Math.floor(side * getPreset(cellByName, String(props.resolution.value))))
  const scale = side * 0.27
  const center = { x: w * 0.5, y: h * 0.52 }
  const accent = getColor(String(props.accent.value))
  const density = getPreset(densityByName, String(props.density.value))
  const accentAmount = getPreset(accentByName, String(props.accentAmount.value))
  const symbols = String(props.symbols.value)

  const projected = cube.map((point) => project(rotate(point, angle), center, scale))
  const tiles = rasterizeCube(projected, cell, density, accentAmount)

  context.fillStyle = getColor(String(props.background.value), 0)
  context.fillRect(0, 0, w, h)
  context.imageSmoothingEnabled = false
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.font = `900 ${Math.round(cell * 0.96)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

  for (const tile of tiles) {
    drawTile(context, tile, cell, accent, symbols)
  }
}

export const rendering: Rendering = "2d"
export const fps = 60
export const duration = loopDuration
export const name = "ASCII 3D Raster Cube"
export const buildConfig = {
  resizing: "window",
}

function rotate(point: Vec3, angle: number): Vec3 {
  const wobble = Math.sin(angle) * 0.14
  const ax = -0.58 + wobble
  const ay = angle + 0.82
  const az = Math.sin(angle) * 0.18 - 0.08

  return rotateZ(rotateY(rotateX(point, ax), ay), az)
}

function project(point: Vec3, center: Vec2, scale: number): ProjectedVertex {
  const projected = projectPerspective(point, center, scale, distance)

  return {
    x: projected.x,
    y: projected.y,
    world: point,
  }
}

function rasterizeCube(vertices: ProjectedVertex[], cell: number, densityScale: number, accentScale: number) {
  const tiles = new Map<string, Tile>()
  const visibleFaces = faces
    .map((face) => {
      const a = vertices[face.vertices[0]].world
      const b = vertices[face.vertices[1]].world
      const c = vertices[face.vertices[2]].world
      const normal = normalize(cross(subtract(b, a), subtract(c, a)))
      const depth = face.vertices.reduce((sum, index) => sum + vertices[index].world.z, 0) / face.vertices.length

      return { ...face, depth, normal }
    })
    .filter((face) => face.normal.z > -0.03)
    .sort((a, b) => a.depth - b.depth)

  for (const face of visibleFaces) {
    const polygon = face.vertices.map((index) => vertices[index])
    const bounds = getGridBounds(polygon, cell)
    const shade = clamp(0.32 + dot(face.normal, light) * 0.68, 0, 1)

    for (let row = bounds.top; row <= bounds.bottom; row++) {
      for (let col = bounds.left; col <= bounds.right; col++) {
        const x = col * cell + cell * 0.5
        const y = row * cell + cell * 0.5

        if (!insidePolygon({ x, y }, polygon)) continue

        const seed = hash2(col * 23 + face.id * 101, row * 29 + face.id * 97)
        const edge = distanceToPolygonEdge({ x, y }, polygon) < cell * 0.72

        if (!edge && seed > clamp(face.density * densityScale, 0, 1)) continue

        tiles.set(`${col}:${row}`, {
          col,
          row,
          x,
          y,
          depth: face.depth,
          shade,
          edge,
          blueBias: clamp(face.blueBias * accentScale, 0, 1),
          seed,
        })
      }
    }
  }

  return [...tiles.values()].sort((a, b) => a.depth - b.depth || a.row - b.row || a.col - b.col)
}

function drawTile(context: CanvasRenderingContext2D, tile: Tile, cell: number, accent: string, symbols: string) {
  const noise = tile.seed
  const blueTile = tile.edge
    ? noise < tile.blueBias * 0.95
    : noise < tile.blueBias * clamp(1.15 - tile.shade, 0.35, 1.15)
  const ink = blueTile ? accent : black
  const mark = pickMark(tile, noise, blueTile, symbols)

  context.fillStyle = ink

  if (mark === "block") {
    fillCenteredRect(context, tile.x, tile.y, cell * 0.84, cell * 0.84)
    return
  }

  if (mark === "slash") {
    const left = tile.x - cell * 0.43
    const top = tile.y - cell * 0.43

    context.beginPath()
    context.moveTo(left + cell * 0.86, top)
    context.lineTo(left + cell * 0.86, top + cell * 0.86)
    context.lineTo(left, top + cell * 0.86)
    context.closePath()
    context.fill()
    return
  }

  if (mark === "bar") {
    fillCenteredRect(context, tile.x, tile.y, cell * 0.9, cell * 0.2)
    return
  }

  if (mark === "corner") {
    fillCenteredRect(context, tile.x - cell * 0.26, tile.y - cell * 0.3, cell * 0.16, cell * 0.62)
    fillCenteredRect(context, tile.x, tile.y - cell * 0.3, cell * 0.66, cell * 0.16)
    return
  }

  context.fillText(mark, tile.x, tile.y + cell * 0.03)
}

function pickMark(tile: Tile, noise: number, blueTile: boolean, symbols: string) {
  if (symbols === "binary") return noise < 0.5 ? "0" : "1"
  if (symbols === "blocks") return noise < 0.82 || tile.edge || blueTile ? "block" : "bar"
  if (symbols === "linework") {
    if (noise < 0.34) return "slash"
    if (noise < 0.68) return "bar"
    return "corner"
  }

  if (blueTile && noise < 0.55) return "block"
  if (tile.edge && noise < 0.62) return "block"
  if (tile.shade > 0.72 && noise < 0.56) return "block"
  if (tile.shade < 0.38 && noise < 0.44) return noise < 0.22 ? "0" : "1"
  if (noise < 0.2) return "slash"
  if (noise < 0.36) return "bar"
  if (noise < 0.48) return "corner"

  return noise < 0.72 ? "0" : "1"
}
