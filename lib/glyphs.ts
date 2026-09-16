import { clamp } from "./random"

export type GlyphGrid = { columns: number; rows: number }

export type GlyphSampler = {
  /** Ink coverage, from 0 to 1, per cell of the box, with the glyph centred in it. */
  coverage: (character: string, family: string, box: GlyphGrid, capHeight: number) => Float32Array
  /** Widest ink extent of these characters, in cells, at that cap height. */
  widest: (characters: readonly string[], family: string, capHeight: number) => number
}

/** Cells are small, so two samples per axis are enough to keep glyph edges gradual. */
const supersample = 2
const probeSize = 100
const cacheLimit = 320

/**
 * Glyphs share one cap height per grid, so each typeface keeps its own proportions:
 * an I stays narrow, an M stays wide, and cap heights line up across both fonts.
 */
export function createGlyphSampler(): GlyphSampler {
  const coverages = new Map<string, Float32Array>()
  const widths = new Map<string, number>()
  let surface: { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | undefined

  const measure = () => (surface ??= createSurface()).context

  return {
    coverage(character, family, box, capHeight) {
      const key = `${character}|${family}|${box.columns}x${box.rows}|${capHeight}`
      const cached = coverages.get(key)
      if (cached) return cached

      const context = measure()
      resize(context.canvas, box.columns * supersample, box.rows * supersample)
      const coverage = rasterize(context, character, family, box, capHeight * supersample)
      if (coverages.size >= cacheLimit) {
        const oldest = coverages.keys().next().value
        if (oldest !== undefined) coverages.delete(oldest)
      }
      coverages.set(key, coverage)
      return coverage
    },

    widest(characters, family, capHeight) {
      const key = `${family}|${capHeight}|${characters.length}`
      const cached = widths.get(key)
      if (cached !== undefined) return cached

      const context = measure()
      context.font = `${fitFontSize(context, family, capHeight)}px ${family}, monospace`
      const widest = characters.reduce((width, character) => Math.max(width, inkWidth(context, character)), 1)
      widths.set(key, widest)
      return widest
    },
  }
}

function createSurface() {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Glyph rasterizing needs a 2d context")
  return { canvas, context }
}

function resize(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width === width && canvas.height === height) return
  canvas.width = width
  canvas.height = height
}

/** Scaling from a measured cap height keeps both typefaces optically the same size. */
function fitFontSize(context: CanvasRenderingContext2D, family: string, capHeight: number) {
  context.font = `${probeSize}px ${family}, monospace`
  const measured = context.measureText("H").actualBoundingBoxAscent || probeSize * 0.7
  return Math.max(1, (capHeight * probeSize) / measured)
}

function inkWidth(context: CanvasRenderingContext2D, character: string) {
  const metrics = context.measureText(character)
  return metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
}

function rasterize(
  context: CanvasRenderingContext2D,
  character: string,
  family: string,
  box: GlyphGrid,
  capHeight: number,
) {
  const width = box.columns * supersample
  const height = box.rows * supersample

  context.font = `${fitFontSize(context, family, capHeight)}px ${family}, monospace`
  context.textAlign = "left"
  context.textBaseline = "alphabetic"
  // Centre the cap box, then lift the baseline if a descender would otherwise fall off the box.
  const descent = context.measureText("pqgy,").actualBoundingBoxDescent
  const baseline = Math.min(height * 0.5 + capHeight * 0.5, height - descent - 1)
  context.clearRect(0, 0, width, height)
  context.fillStyle = "#ffffff"
  context.fillText(
    character,
    width * 0.5 - inkWidth(context, character) * 0.5 + context.measureText(character).actualBoundingBoxLeft,
    baseline,
  )

  const pixels = context.getImageData(0, 0, width, height).data
  const coverage = new Float32Array(box.columns * box.rows)
  const samples = supersample * supersample

  for (let row = 0; row < box.rows; row++) {
    for (let column = 0; column < box.columns; column++) {
      let alpha = 0
      for (let y = 0; y < supersample; y++) {
        const line = (row * supersample + y) * width
        for (let x = 0; x < supersample; x++) {
          alpha += pixels[(line + column * supersample + x) * 4 + 3]
        }
      }
      coverage[row * box.columns + column] = clamp(alpha / (samples * 255), 0, 1)
    }
  }

  return coverage
}
