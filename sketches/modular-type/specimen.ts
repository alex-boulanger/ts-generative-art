import type { GlyphGrid, GlyphSampler } from "@/lib/glyphs"
import type { DitherFrame } from "@/lib/marks"
import { mix, positiveModulo, smooth, valueNoise } from "@/lib/noise"
import { clamp, hash2 } from "@/lib/random"
import type { GlyphStep } from "./steps"

export type Specimen = {
  /** The part of the grid the type occupies. Everything outside it is paper. */
  window: { left: number; top: number; columns: number; rows: number }
  /** Ink and pigment interleaved per window cell, one array per glyph. */
  glyphs: readonly Float32Array[]
}

const channels = 2
/** Cap height as a share of whichever way the frame is tightest, so nothing is ever clipped. */
const capHeightShare = 0.7
const trackingShare = 0.34
const inkFloor = 0.003
const lightScale = 0.055
const pigmentScale = 0.075
/** Cells between the stretch of field one letter reads and the next one's. */
const fieldStride = 7
/** Enough of a sample to place the pigment threshold without sorting every cell of a glyph. */
const rankSample = 2048
const pigmentCoverage = [0.22, 0.34]

/**
 * Letters are cut on a count of frames, so the length of the loop follows from the set
 * rather than the set being squeezed into a fixed length.
 */
export function glyphAt(count: number, frame: number, framesPerLetter: number) {
  return positiveModulo(Math.floor(frame / framesPerLetter), count)
}

/**
 * Every glyph of the set, rasterized, lit and pigmented once for this grid.
 * Each letter is a still: it holds for a few frames and cuts to the next, so a frame is a
 * lookup rather than a drawing and nothing is rasterized during playback.
 */
export function createSpecimen(
  steps: readonly GlyphStep[],
  grid: GlyphGrid,
  sampler: GlyphSampler,
  seed: number,
): Specimen {
  const families = [...new Set(steps.map((step) => step.typeface.family))]
  const characters = (family: string) =>
    steps.filter((step) => step.typeface.family === family).map((step) => step.character)
  // Measure at a probe cap first: the widest glyph of these fonts is what decides how big
  // the cap can be before a letter runs out of frame.
  const ratio = families.reduce(
    (width, family) => Math.max(width, sampler.widest(characters(family), family, grid.rows) / grid.rows),
    0.1,
  )
  const capHeight = Math.round(capHeightShare * Math.min(grid.rows, grid.columns / ((1 + trackingShare) * ratio)))
  // One box for every glyph, so the set keeps the even measure of a modular grid.
  const box = {
    columns: Math.min(grid.columns, Math.ceil(ratio * capHeight * (1 + trackingShare))),
    rows: grid.rows,
  }
  const coverages = steps.map((step) => sampler.coverage(step.character, step.typeface.family, box, capHeight))
  const band = findBand(coverages, box)
  const window = {
    left: Math.floor((grid.columns - box.columns) / 2),
    top: band.top,
    columns: box.columns,
    rows: band.bottom - band.top + 1,
  }
  const fields = bakeFields(window, box.rows, steps.length, seed)

  return { window, glyphs: coverages.map((coverage, index) => bake(coverage, box, window, fields, index)) }
}

/**
 * One long strip of light and pigment for the whole set, resolved once.
 * Each letter reads its own stretch of it, so every glyph is lit and worn differently
 * without paying for a field of its own.
 */
function bakeFields(window: Specimen["window"], rows: number, count: number, seed: number) {
  const columns = window.columns + count * fieldStride
  const light = new Float32Array(window.rows * columns)
  const patch = new Float32Array(window.rows * columns)

  for (let row = 0; row < window.rows; row++) {
    const v = (row + window.top + 0.5) / rows
    const line = row * columns

    for (let column = 0; column < columns; column++) {
      light[line + column] = shadeAt(column, v, seed)
      patch[line + column] = patchAt(column, v, seed)
    }
  }

  return { light, patch, columns }
}

export function composeSpecimen(specimen: Specimen, index: number): DitherFrame {
  const { window, glyphs } = specimen
  const baked = glyphs[index]
  const cells = window.rows * window.columns
  const density = new Array<number>(cells)
  const accents = new Array<number>(cells)

  for (let cell = 0; cell < cells; cell++) {
    density[cell] = baked[cell * channels]
    accents[cell] = baked[cell * channels + 1]
  }

  return { density, accents, columns: window.columns, columnOffset: window.left, rowOffset: window.top }
}

/** Light and pigment are read at a per-letter offset into the shared fields. */
function bake(
  coverage: Float32Array,
  box: GlyphGrid,
  window: Specimen["window"],
  fields: ReturnType<typeof bakeFields>,
  index: number,
) {
  const baked = new Float32Array(window.rows * window.columns * channels)
  const patches: number[] = []
  const offset = index * fieldStride

  for (let row = 0; row < window.rows; row++) {
    const source = (row + window.top) * box.columns
    const field = row * fields.columns + offset

    for (let column = 0; column < window.columns; column++) {
      const ink = coverage[source + column]
      // Paper cells stay at zero, so the fields are only read under the type.
      if (ink <= inkFloor) continue
      const target = (row * window.columns + column) * channels
      baked[target] = clamp(ink * fields.light[field + column], 0, 1)
      baked[target + 1] = fields.patch[field + column]
      patches.push(baked[target + 1])
    }
  }

  return distributePigment(baked, patches, index)
}

/**
 * A letter is a small window onto the patch field, so a raw threshold would leave one glyph
 * fully tinted and the next one bare. Ranking each glyph's own values keeps the pigment
 * restrained wherever the field happens to fall.
 */
function distributePigment(baked: Float32Array, patches: number[], index: number) {
  if (patches.length === 0) return baked

  const stride = Math.max(1, Math.floor(patches.length / rankSample))
  const sorted = patches.filter((_, position) => position % stride === 0).sort((a, b) => a - b)
  const coverage = mix(pigmentCoverage[0], pigmentCoverage[1], hash2(index, 97, 761))
  const threshold = sorted[Math.floor((sorted.length - 1) * (1 - coverage))]
  const peak = sorted[Math.floor((sorted.length - 1) * 0.97)]
  const range = Math.max(0.015, peak - threshold)

  for (let cell = 0; cell < baked.length; cell += channels) {
    if (baked[cell] <= 0) continue
    baked[cell + 1] = smooth(clamp((baked[cell + 1] - threshold) / range, 0, 1))
  }

  return baked
}

function findBand(glyphs: readonly Float32Array[], box: GlyphGrid) {
  let top = box.rows - 1
  let bottom = 0

  for (const coverage of glyphs) {
    for (let row = 0; row < box.rows; row++) {
      if (row >= top && row <= bottom) continue
      for (let column = 0; column < box.columns; column++) {
        if (coverage[row * box.columns + column] <= inkFloor) continue
        top = Math.min(top, row)
        bottom = Math.max(bottom, row)
        break
      }
    }
  }

  return { top: Math.max(0, top - 1), bottom: Math.min(box.rows - 1, bottom + 1) }
}

/** Letters are solid enough to read, with lighter passages where the dither can be seen working. */
function shadeAt(x: number, v: number, seed: number) {
  const broad = valueNoise(x * lightScale, v * 3.2, seed + 307)
  const grain = valueNoise(x * lightScale * 2.6, v * 7.8, seed + 311)
  return clamp(0.56 + (1 - v) * 0.2 + (broad * 0.62 + grain * 0.38) * 0.32, 0, 1)
}

/** Two scales of patch: broad enough to cross a letter, fine enough to wear at its edges. */
function patchAt(x: number, v: number, seed: number) {
  return (
    valueNoise(x * pigmentScale, v * 2.6, seed + 401) * 0.55 +
    valueNoise(x * pigmentScale * 2.5, v * 6.5, seed + 409) * 0.45
  )
}
