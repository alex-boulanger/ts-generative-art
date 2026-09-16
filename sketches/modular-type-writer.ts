import type { Load, Props, Rendering, Update } from "@fragment/types"

import { createGlyphSampler } from "@/lib/glyphs"
import { drawBayer, type DitherFrame } from "@/lib/marks"
import { initialColors, randomizeColors } from "@/lib/palettes"

import { composeSpecimen, createSpecimen } from "./modular-type/specimen"
import { createSteps } from "./modular-type/steps"
import { loadTypefaces, typefaceNames, typefaces } from "./modular-type/typefaces"

export const rendering: Rendering = "2d"
// Keep the live canvas painted even when Fragment clears or remounts its preview.
// Nothing uses time: each refresh draws the same still composition.
export const fps = 30
export const name = "Modular Type Writer"
export const buildConfig = { resizing: "window" }

const resolution = 96
const glyphs = new Map<string, DitherFrame>()
let colors = initialColors()
let glyphFit = { centerX: resolution / 2, centerY: resolution / 2, side: resolution }

export let props = {
  text: { value: "WRITE\nWITH\nLETTERS", type: "textarea", params: { height: "160px" } },
  cols: { value: 7, params: { min: 1, max: 40, step: 1 } },
  randomizePalette: {
    type: "button",
    params: { label: "randomize palette" },
    value: () => {
      const previousBackground = colors.background
      do {
        colors = randomizeColors()
      } while (colors.background === previousBackground)
    },
  },
} satisfies Props

export const load: Load<"2d"> = async () => {
  await loadTypefaces()
  const steps = createSteps("full", "both")
  const specimen = createSpecimen(steps, { columns: resolution, rows: resolution }, createGlyphSampler(), 11)
  let left = resolution
  let top = resolution
  let right = 0
  let bottom = 0
  steps.forEach((step, index) => {
    const frame = composeSpecimen(specimen, index)
    glyphs.set(`${step.typeface.family}:${step.character}`, frame)
    frame.density.forEach((density, index) => {
      if (density <= 0) return
      const x = (index % frame.columns) + (frame.columnOffset ?? 0)
      const y = Math.floor(index / frame.columns) + (frame.rowOffset ?? 0)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x + 1)
      bottom = Math.max(bottom, y + 1)
    })
  })
  // Fit the actual ink, excluding the specimen's padding. One shared scale keeps
  // letter proportions and baselines consistent, with room for descenders.
  glyphFit = { centerX: (left + right) / 2, centerY: (top + bottom) / 2, side: Math.max(right - left, bottom - top, 1) }
}

/** Wrap by character count, retaining spaces, explicit newlines and empty lines. */
export function layoutText(text: string, columns: number) {
  const cols = Number.isFinite(columns) ? Math.max(1, Math.min(40, Math.floor(columns))) : 7
  const lines = text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n")
  const rows = lines.flatMap((line) => {
    const characters = Array.from(line)
    if (characters.length === 0) return [[] as string[]]
    const wrapped: string[][] = []
    for (let start = 0; start < characters.length; start += cols) {
      wrapped.push(characters.slice(start, start + cols))
    }
    return wrapped
  })
  return { cols, rows }
}

export const update: Update<"2d"> = ({ context, width, height, pixelRatio }) => {
  const w = width * pixelRatio
  const h = height * pixelRatio
  if (w <= 0 || h <= 0) return

  const { cols, rows } = layoutText(props.text.value, props.cols.value)
  const margin = Math.min(w, h) * 0.05
  const cell = Math.min((w - margin * 2) / cols, (h - margin * 2) / rows.length)
  const left = (w - cols * cell) / 2
  const top = (h - rows.length * cell) / 2

  context.save()
  context.fillStyle = colors.background
  context.fillRect(0, 0, w, h)
  context.imageSmoothingEnabled = false
  context.translate(left, top)

  const dot = (cell * 1.2) / glyphFit.side
  rows.forEach((characters, row) => {
    characters.forEach((character, column) => {
      if (character === " ") return
      const family = typefaceNames[(row * cols + column) % typefaceNames.length]
      const familyName = typefaces[family].family
      // Unsupported characters occupy one cell and use the font's question mark.
      const frame = glyphs.get(`${familyName}:${character}`) ?? glyphs.get(`${familyName}:?`)
      if (!frame) return
      context.save()
      context.translate((column + 0.5) * cell - glyphFit.centerX * dot, (row + 0.5) * cell - glyphFit.centerY * dot)
      drawBayer(context, frame, dot, colors)
      context.restore()
    })
  })
  context.restore()
}
