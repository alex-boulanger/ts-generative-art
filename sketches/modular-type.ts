import type { Load, Props, Rendering, Update } from "@fragment/types"

import { createGlyphSampler } from "@/lib/glyphs"
import { drawBayer, type MarkColors } from "@/lib/marks"
import { createPaletteWalk } from "@/lib/palettes"
import { createSeededRandom } from "@/lib/random"

import { composeSpecimen, createSpecimen, glyphAt, type Specimen } from "./modular-type/specimen"
import { characterSetNames, createSteps, type GlyphStep } from "./modular-type/steps"
import { loadTypefaces, typefaceOptions } from "./modular-type/typefaces"

export const rendering: Rendering = "2d"
export const fps = 30
/** Frames a letter is held for. Long enough to be read, short enough to stay a flicker. */
export const framesPerLetter = 3
export const name = "Modular Type Specimen"
export const buildConfig = { resizing: "window" }

const defaultProps = { typeface: "both", characters: "letters" }
const sampleGlyph = createGlyphSampler()

/** The loop is as long as the set needs: one letter after another, five frames each. */
export let duration = loopDuration(createSteps(defaultProps.characters, defaultProps.typeface).length)

let sequence: { key: string; steps: GlyphStep[] } | undefined
let specimen: { key: string; specimen: Specimen } | undefined
let palettes: { key: string; colors: MarkColors[] } | undefined

export let props = {
  typeface: { value: defaultProps.typeface, params: { options: typefaceOptions } },
  characters: { value: defaultProps.characters, params: { options: characterSetNames } },
  seed: { value: 11, params: { min: 0, max: 999, step: 1 } },
} satisfies Props

export const load: Load<"2d"> = async () => {
  await loadTypefaces()
}

export const update: Update<"2d"> = ({ context, width, height, pixelRatio, time, playhead }) => {
  const w = width * pixelRatio
  const h = height * pixelRatio
  if (w <= 0 || h <= 0) return

  const cell = cellSize(Math.min(w, h))
  const grid = { columns: Math.ceil(w / cell), rows: Math.ceil(h / cell) }
  const steps = getSequence()
  const seed = Number(props.seed.value)
  const phase = playhead ?? ((time / 1000) % duration) / duration
  const index = glyphAt(steps.length, Math.round(phase * fps * duration), framesPerLetter)
  const colors = getPalettes(steps.length, seed)[index]
  const frame = composeSpecimen(getSpecimen(steps, grid, seed), index)

  context.save()
  context.fillStyle = colors.background
  context.fillRect(0, 0, w, h)
  context.imageSmoothingEnabled = false
  drawBayer(context, frame, cell, colors)
  context.restore()
}

export function cellSize(side: number) {
  return Math.max(3, Math.round(side * 0.0045))
}

/** One colour changes per letter, so the palette walks through the loop instead of flashing. */
export function getPalettes(count: number, seed: number) {
  const key = `${count}:${seed}`
  if (palettes?.key !== key) {
    palettes = { key, colors: createPaletteWalk(count, createSeededRandom(seed * 131 + 7)) }
  }
  return palettes.colors
}

export function loopDuration(count: number) {
  return (count * framesPerLetter) / fps
}

function getSequence() {
  const key = `${props.characters.value}:${props.typeface.value}`
  if (sequence?.key !== key) {
    sequence = { key, steps: createSteps(String(props.characters.value), String(props.typeface.value)) }
    // Fragment reads the length once per load, so a set chosen here lands on the next export.
    duration = loopDuration(sequence.steps.length)
  }
  return sequence.steps
}

/**
 * Rebuilding rasterizes and pigments the whole set, so it happens on a resize
 * or a prop change and never mid-loop.
 */
function getSpecimen(steps: GlyphStep[], grid: { columns: number; rows: number }, seed: number) {
  const key = `${props.characters.value}:${props.typeface.value}:${seed}:${grid.columns}x${grid.rows}`
  if (specimen?.key !== key) specimen = { key, specimen: createSpecimen(steps, grid, sampleGlyph, seed) }
  return specimen.specimen
}
