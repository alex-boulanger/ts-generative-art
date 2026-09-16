import type { TerrainSample } from "./heightfield"
import { clamp, hash2 } from "./random"

export type MarkColors = { background: string; ink: string; accent: string; lightOnDark: boolean }

/** Everything a threshold needs: one luminance and one pigment value per grid cell. */
export type DitherFrame = {
  density: readonly number[]
  /** Pigment coverage, from 0 to 1, independent of luminance. */
  accents: readonly number[]
  /** Width of the window the frame describes, which is the stride of both arrays. */
  columns: number
  /** Where that window sits on the grid, for frames that cover part of the canvas. */
  columnOffset?: number
  rowOffset?: number
}
export type MarkFrame = DitherFrame & {
  samples: readonly TerrainSample[]
  rows: number
}
export type DitherRenderer = (
  context: CanvasRenderingContext2D,
  frame: DitherFrame,
  cell: number,
  colors: MarkColors,
) => void
export type MarkRenderer = (
  context: CanvasRenderingContext2D,
  frame: MarkFrame,
  cell: number,
  colors: MarkColors,
) => void

const bayer8 = [
  0, 48, 12, 60, 3, 51, 15, 63, 32, 16, 44, 28, 35, 19, 47, 31, 8, 56, 4, 52, 11, 59, 7, 55, 40, 24, 36, 20, 43, 27, 39,
  23, 2, 50, 14, 62, 1, 49, 13, 61, 34, 18, 46, 30, 33, 17, 45, 29, 10, 58, 6, 54, 9, 57, 5, 53, 42, 26, 38, 22, 41, 25,
  37, 21,
]

export const drawBayer: DitherRenderer = (context, frame, cell, colors) => {
  const { density, accents, columns, columnOffset = 0, rowOffset = 0 } = frame
  for (let index = 0; index < density.length; index++) {
    const column = (index % columns) + columnOffset
    const row = Math.floor(index / columns) + rowOffset
    const threshold = (bayer8[(row % 8) * 8 + (column % 8)] + 0.5) / bayer8.length
    const active = density[index] > threshold

    if (!active) continue

    context.fillStyle = accents[index] > accentThreshold(column, row) ? colors.accent : colors.ink
    context.fillRect(column * cell, row * cell, cell + 0.5, cell + 0.5)
  }
}

export const drawAscii: MarkRenderer = (context, frame, cell, colors) => {
  const { samples, density, accents, columns } = frame
  fitAsciiFont(context, cell)
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.lineJoin = "round"

  for (let index = 0; index < density.length; index++) {
    const amount = clamp(density[index], 0, 0.999)
    const glyph = pickGlyph(samples[index], amount)

    if (glyph === " ") continue

    const column = index % columns
    const row = Math.floor(index / columns)
    const ink = accents[index] > accentThreshold(column, row) ? colors.accent : colors.ink
    context.fillStyle = ink

    if (samples[index].hit) {
      context.strokeStyle = ink
      context.strokeText(glyph, column * cell + cell * 0.5, row * cell + cell * 0.54)
    }

    context.fillText(glyph, column * cell + cell * 0.5, row * cell + cell * 0.54)
  }
}

const glyphBands = [
  [".", ",", "`", "'"],
  [":", ";", "-", "_", "!", "i", "l"],
  ["+", "=", "~", "*", "x", "o", "v", "^", "c", "s", "z"],
  ["X", "O", "H", "K", "N", "Z", "0", "2", "5", "8"],
  ["#", "%", "@", "&", "M", "W", "B", "8"],
]
const leftGlyphs = ["/", "<", "{", "(", "7", "Y"]
const rightGlyphs = ["\\", ">", "}", ")", "L", "J"]
const asciiGlyphs = [...new Set([...glyphBands.flat(), ...leftGlyphs, ...rightGlyphs])]

function fitAsciiFont(context: CanvasRenderingContext2D, cell: number) {
  const family = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  const requestedSize = Math.ceil(cell * 1.55)
  context.lineWidth = Math.max(0.5, cell * 0.05)
  context.font = `900 ${requestedSize}px ${family}`

  let widest = 0
  let tallest = 0
  for (const glyph of asciiGlyphs) {
    const metrics = context.measureText(glyph)
    widest = Math.max(widest, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight)
    tallest = Math.max(tallest, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent)
  }

  // Stroke expands the glyph on both axes, so reserve its full width plus one clear pixel.
  const available = Math.max(1, cell - context.lineWidth - 1)
  const scale = Math.min(1, available / Math.max(widest, tallest, 1))
  context.font = `900 ${Math.max(1, Math.floor(requestedSize * scale))}px ${family}`
}

export function pickGlyph(sample: TerrainSample, density: number) {
  if (density < 0.13) return " "

  // Ray coordinates distinguish adjacent cells even on broad, nearly level surfaces.
  // Neither hash depends on lighting or time, so variation stays anchored during the loop.
  const x = Math.floor(sample.skyX * 8192)
  const y = Math.floor(sample.skyY * 8192)
  const variant = hash2(x, y, 31)
  if (!sample.hit) {
    if (density < 0.17) return " "
    return glyphBands[0][Math.floor(variant * glyphBands[0].length)]
  }

  const character = hash2(x, y, 137)
  const amount = clamp(density + (character - 0.5) * 0.08, 0, 1)
  // A minority of midtones lean with the slope; most describe tone with mixed shapes.
  if (amount >= 0.28 && amount < 0.78 && character < 0.24 && Math.abs(sample.normal.x) > 0.14) {
    const glyphs = sample.normal.x < 0 ? leftGlyphs : rightGlyphs
    return glyphs[Math.floor(variant * glyphs.length)]
  }

  const band = amount < 0.27 ? 0 : amount < 0.4 ? 1 : amount < 0.61 ? 2 : amount < 0.82 ? 3 : 4
  const glyphs = glyphBands[band]
  return glyphs[Math.floor(variant * glyphs.length)]
}

// Decorrelate pigment coverage from luminance so patches keep the underlying dither texture.
function accentThreshold(column: number, row: number) {
  return (bayer8[((column + 3) % 8) * 8 + ((row + 5) % 8)] + 0.5) / bayer8.length
}
