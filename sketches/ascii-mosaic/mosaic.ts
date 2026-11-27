import { palette } from "@/lib/palettes"
import { clamp, createSeededRandom, hash2 } from "@/lib/random"

export type Sample = { red: number; green: number; blue: number }
export type SourceGrid = { columns: number; rows: number; aspect: number; samples: Sample[] }
type Swatch = Sample & { hex: string; brightness: number; luminance: number }

export const glyphStyles = ["mixed", "typography", "binary", "geometric"] as const
export type GlyphStyle = (typeof glyphStyles)[number]
type MosaicStyle = { textureIntensity: number; glyphStyle: GlyphStyle }

const families = Object.keys(palette.color) as (keyof typeof palette.color)[]
const mixedGlyphs = [
  [".", ":", "'", ",", "-", "bar"],
  ["+", "/", "\\", "=", "i", "1", "corner"],
  ["x", "o", "s", "z", "2", "5", "slash", "corner"],
  ["X", "O", "H", "K", "N", "0", "8", "slash"],
  ["#", "%", "@", "&", "M", "W", "B", "block"],
]
const glyphs: Record<GlyphStyle, string[][]> = {
  mixed: mixedGlyphs,
  typography: [
    [".", ":", "'", ",", "-"],
    ["i", "l", "t", "f", "r", "1", "7"],
    ["a", "e", "o", "s", "v", "x", "2", "5"],
    ["X", "O", "H", "K", "N", "Z", "0", "8"],
    ["#", "%", "@", "&", "M", "W", "B"],
  ],
  binary: Array.from({ length: 5 }, () => ["0", "1"]),
  geometric: [
    ["dot", "bar"],
    ["bar", "cross", "corner", "diagonal"],
    ["cross", "corner", "ring", "diamond"],
    ["slash", "diamond", "ring"],
    ["block", "slash"],
  ],
}

export function brightness({ red, green, blue }: Sample) {
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

/** A single set of accents per composition; changing resolution keeps that set. */
export function mosaicPalette(seed: number, full: boolean) {
  const random = createSeededRandom(seed)
  const shuffled = [...families]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]]
  }
  const accents = full ? families : shuffled.slice(0, random() < 0.35 ? 1 : 2)
  const neutrals = full ? palette.greyscale : [palette.ink.dark, palette.ink.light]
  return [...new Set([...neutrals, ...accents.flatMap((family) => palette.color[family])])].map(swatch)
}

/** Reuse the surface across animation frames; each tile repaints its background. */
export function renderMosaic(
  grid: SourceGrid,
  seed: number,
  full: boolean,
  canvas = document.createElement("canvas"),
  { textureIntensity = 1, glyphStyle = "mixed" }: Partial<MosaicStyle> = {},
) {
  const width = Math.min(grid.columns * 28, 2800, 2800 * grid.aspect)
  const height = Math.max(1, Math.round(width / grid.aspect))
  if (canvas.width !== Math.max(1, Math.round(width))) canvas.width = Math.max(1, Math.round(width))
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Mosaic rendering needs a 2d context")

  const colors = mosaicPalette(seed, full)
  const texture = clamp(textureIntensity, 0, 1)
  const bands = glyphs[glyphStyle]
  const black = colors.find((color) => color.hex === palette.ink.dark)!
  const white = colors.find((color) => color.hex === palette.ink.light)!
  const cellWidth = canvas.width / grid.columns
  const cellHeight = canvas.height / grid.rows
  context.font = `900 ${cellWidth * 1.36}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
  context.textAlign = "center"
  context.textBaseline = "alphabetic"

  const levels = grid.samples.map(brightness).sort((a, b) => a - b)
  const low = levels[Math.floor(levels.length * 0.04)] ?? 0
  const high = levels[Math.floor(levels.length * 0.96)] ?? 1
  // Flat images keep their actual brightness instead of amplifying tiny variations.
  const range = high - low

  grid.samples.forEach((sample, index) => {
    const column = index % grid.columns
    const row = Math.floor(index / grid.columns)
    const variant = hash2(column, row, seed)
    const light = brightness(sample)
    const tone = (range < 0.35 ? light : clamp((light - low) / range, 0, 1)) * 0.8 + 0.1
    const target = clamp(tone + (hash2(column, row, seed + 71) - 0.5) * 0.2 * texture, 0.03, 0.97)
    const ranked = colors
      .map((color) => ({ color, score: colorScore(sample, color, target) }))
      .sort((a, b) => a.score - b.score)
    // Nearby colors vary independently of symbol choice; no threshold matrix or diffusion.
    const background = ranked[variant < 1 - 0.38 * texture ? 0 : variant < 1 - 0.09 * texture ? 1 : 2].color
    const candidates = colors.filter((color) => contrast(color, background) >= 3)
    const ink =
      hash2(column, row, seed + 401) < texture
        ? candidates[Math.floor(hash2(column, row, seed + 137) * candidates.length)]
        : background.luminance > 0.18
          ? black
          : white
    const density = clamp(1 - tone + (hash2(column, row, seed + 211) - 0.5) * 0.4 * texture, 0, 0.999)
    const band = bands[Math.floor(density * bands.length)]
    const mark = band[Math.floor(hash2(column, row, seed + 307) * band.length)]
    const x = column * cellWidth
    const y = row * cellHeight

    context.fillStyle = background.hex
    // Integer boundaries meet exactly, so fractional tile sizes cannot leave seams.
    context.fillRect(
      Math.round(x),
      Math.round(y),
      Math.round(x + cellWidth) - Math.round(x),
      Math.round(y + cellHeight) - Math.round(y),
    )
    context.fillStyle = ink.hex
    context.globalAlpha = 0.2 + texture * 0.8
    drawMark(context, mark, x, y, cellWidth, cellHeight)
    context.globalAlpha = 1
  })
  return canvas
}

function drawMark(
  context: CanvasRenderingContext2D,
  mark: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const left = x + width * 0.14
  const top = y + height * 0.16
  if (mark === "block") {
    context.fillRect(left, top, width * 0.72, height * 0.68)
  } else if (mark === "bar") {
    context.fillRect(left, y + height * 0.45, width * 0.72, height * 0.1)
  } else if (mark === "dot") {
    context.beginPath()
    context.arc(x + width / 2, y + height / 2, width * 0.1, 0, Math.PI * 2)
    context.fill()
  } else if (mark === "cross") {
    context.fillRect(x + width * 0.43, top, width * 0.14, height * 0.68)
    context.fillRect(left, y + height * 0.45, width * 0.72, height * 0.1)
  } else if (mark === "ring") {
    context.beginPath()
    context.ellipse(x + width / 2, y + height / 2, width * 0.29, height * 0.29, 0, 0, Math.PI * 2)
    context.strokeStyle = context.fillStyle
    context.lineWidth = width * 0.12
    context.stroke()
  } else if (mark === "diamond") {
    context.beginPath()
    context.moveTo(x + width / 2, top)
    context.lineTo(left + width * 0.72, y + height / 2)
    context.lineTo(x + width / 2, top + height * 0.68)
    context.lineTo(left, y + height / 2)
    context.closePath()
    context.fill()
  } else if (mark === "diagonal") {
    context.beginPath()
    context.moveTo(left, top + height * 0.68)
    context.lineTo(left + width * 0.72, top)
    context.strokeStyle = context.fillStyle
    context.lineWidth = width * 0.12
    context.stroke()
  } else if (mark === "corner") {
    context.fillRect(left, top, width * 0.16, height * 0.68)
    context.fillRect(left, top, width * 0.72, height * 0.1)
  } else if (mark === "slash") {
    context.beginPath()
    context.moveTo(left + width * 0.72, top)
    context.lineTo(left + width * 0.72, top + height * 0.68)
    context.lineTo(left, top + height * 0.68)
    context.closePath()
    context.fill()
  } else {
    const metrics = context.measureText(mark)
    const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
    const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
    context.fillText(
      mark,
      x + (width - inkWidth) / 2 + metrics.actualBoundingBoxLeft,
      y + (height - inkHeight) / 2 + metrics.actualBoundingBoxAscent,
    )
  }
}

function colorScore(source: Sample, color: Swatch, target: number) {
  // Compare chroma separately: the palette owns brightness, the source suggests hue.
  const sourceLight = brightness(source)
  const chroma = Math.hypot(
    source.red - sourceLight - (color.red - color.brightness),
    source.green - sourceLight - (color.green - color.brightness),
    source.blue - sourceLight - (color.blue - color.brightness),
  )
  return Math.abs(color.brightness - target) * 3.2 + chroma * 0.65
}

function swatch(hex: string): Swatch {
  const [red, green, blue] = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
  const sample = { red, green, blue }
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return {
    ...sample,
    hex,
    brightness: brightness(sample),
    luminance: brightness({ red: linear(red), green: linear(green), blue: linear(blue) }),
  }
}

function contrast(a: Swatch, b: Swatch) {
  return (Math.max(a.luminance, b.luminance) + 0.05) / (Math.min(a.luminance, b.luminance) + 0.05)
}
