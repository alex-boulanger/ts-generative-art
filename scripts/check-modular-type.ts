import type { GlyphGrid, GlyphSampler } from "../lib/glyphs"
import { drawBayer, type DitherFrame, type MarkColors } from "../lib/marks"
import { createPaletteWalk, randomizeColors } from "../lib/palettes"
import { clamp, createSeededRandom, hash2 } from "../lib/random"
import { cellSize, duration, fps, framesPerLetter, getPalettes, loopDuration, props } from "../sketches/modular-type"
import { composeSpecimen, createSpecimen, glyphAt } from "../sketches/modular-type/specimen"
import { characterSetNames, createSteps } from "../sketches/modular-type/steps"
import { typefaceOptions } from "../sketches/modular-type/typefaces"

const frames = Math.round(fps * duration)
const grid: GlyphGrid = { columns: 128, rows: 72 }
const lightColors: MarkColors = { background: "#ffffff", ink: "#000000", accent: "#0000ff", lightOnDark: false }
const darkColors: MarkColors = { background: "#111111", ink: "#ffffff", accent: "#ff8833", lightOnDark: true }
const selections = ["both", "01", "02"]
const roles = ["background", "ink", "accent"] as const
const stubWidth = 0.2

/**
 * Stands in for the browser rasterizer: a seeded ring per character, so the stand-in has
 * the soft edges, counters and varying width of real letters without needing a canvas.
 */
const stubSampler: GlyphSampler = {
  coverage(character, family, box, capHeight) {
    const width = box.columns * (0.5 + hash2(character.charCodeAt(0), family.length, 11) * 0.3)
    const height = capHeight
    const stem = 2.5
    const coverage = new Float32Array(box.columns * box.rows)

    for (let row = 0; row < box.rows; row++) {
      for (let column = 0; column < box.columns; column++) {
        const x = Math.abs(column + 0.5 - box.columns * 0.5)
        const y = Math.abs(row + 0.5 - box.rows * 0.5)
        const outer = clamp(1 - Math.max(x - width * 0.5, y - height * 0.5), 0, 1)
        const inner = clamp(1 - Math.max(width * 0.5 - stem - x, height * 0.5 - stem - y), 0, 1)
        coverage[row * box.columns + column] = clamp(outer - inner, 0, 1)
      }
    }

    return coverage
  },
  widest(_characters, _family, capHeight) {
    return capHeight * stubWidth
  },
}

const failures: string[] = []
let shortestHold = Number.POSITIVE_INFINITY
let longestHold = 0
let minimumAccentShare = Number.POSITIVE_INFINITY
let maximumAccentShare = 0
let checkedFrames = 0

for (const characters of characterSetNames) {
  for (const selection of selections) {
    const steps = createSteps(characters, selection)
    const label = `${characters}/${selection}`

    assert(steps.length > 0, `${label}: sequence has steps`)
    assert(
      steps.every((step) => step.character.trim().length === 1),
      `${label}: every step draws one mark`,
    )
    equal(
      new Set(steps.map((step) => step.typeface.family)).size,
      selection === "both" ? 2 : 1,
      `${label}: typeface selection`,
    )

    // The set decides the length of the loop, not the other way round.
    const own = Math.round(loopDuration(steps.length) * fps)
    equal(own, steps.length * framesPerLetter, `${label}: the loop is the set at ${framesPerLetter} frames a letter`)

    const holds = new Array<number>(steps.length).fill(0)
    let previousIndex = glyphAt(steps.length, own - 1, framesPerLetter)

    for (let frame = 0; frame < own; frame++) {
      const index = glyphAt(steps.length, frame, framesPerLetter)

      assert(index >= 0 && index < steps.length, `${label}: glyph index stays in range`)
      // A steady cut: the sequence steps one letter at a time and skips none.
      const step = (index - previousIndex + steps.length) % steps.length
      assert(step <= 1, `${label}: frame ${frame} skips ${step - 1} letters`)

      previousIndex = index
      holds[index]++
    }

    const skipped = holds.findIndex((count) => count === 0)
    if (skipped >= 0) failures.push(`${label}: glyph ${steps[skipped].character} is never shown`)
    shortestHold = Math.min(shortestHold, ...holds)
    longestHold = Math.max(longestHold, ...holds)

    // Counted in frames, every letter gets exactly the same hold.
    assert(
      holds.every((count) => count === framesPerLetter),
      `${label}: the cadence is uneven`,
    )
    equal(glyphAt(steps.length, own, framesPerLetter), glyphAt(steps.length, 0, framesPerLetter), `${label}: loops`)
    equal(glyphAt(steps.length, 0, framesPerLetter), 0, `${label}: the loop opens on the first glyph`)

    // One colour per letter, so the walk has to be as long as the set.
    const walk = createPaletteWalk(steps.length, createSeededRandom(11))
    equal(walk.length, steps.length, `${label}: a palette per letter`)
    let grounds = 0
    for (let index = 1; index < walk.length; index++) {
      const changed = roles.filter((role) => walk[index][role] !== walk[index - 1][role])
      assert(changed.length <= 1, `${label}: letter ${index} changes ${changed.length} colours at once`)
      // The background is on its own cadence: every other letter, and never in between.
      if (walk[index].background !== walk[index - 1].background) {
        assert(index % 2 === 0, `${label}: the background changes on letter ${index}`)
        grounds++
      }
    }
    const turns = Math.floor((walk.length - 1) / 2)
    equal(grounds, turns, `${label}: the background took ${grounds} of ${turns} turns`)
    for (let index = 1; index < walk.length; index++) {
      assert(
        roles.some((role) => walk[index][role] !== walk[index - 1][role]),
        `${label}: letter ${index} changes no colour at all`,
      )
    }
    assert(
      walk.every(
        (colors) =>
          colors.background !== colors.ink && colors.background !== colors.accent && colors.ink !== colors.accent,
      ),
      `${label}: every palette keeps three distinct colours`,
    )
  }
}

if (shortestHold < 2) failures.push(`A letter is shown for only ${shortestHold} frames`)
if (longestHold > 8) failures.push(`A letter holds for ${longestHold} frames, which is not a quick showcase`)

const steps = createSteps("letters", "both")
const specimen = createSpecimen(steps, grid, stubSampler, 11)
const { window } = specimen

equal(specimen.glyphs.length, steps.length, "One baked glyph per letter")
assert(window.columns > stubWidth * grid.rows * 0.5, "The window clears the widest glyph")
assert(window.left >= 0 && window.left + window.columns <= grid.columns, "The window fits the grid across")
assert(window.top >= 0 && window.top + window.rows <= grid.rows, "The window fits the grid down")
assert(window.rows > 1 && window.columns > 1, "The window has size")
deepEqual(createSpecimen(steps, grid, stubSampler, 11).window, window, "Specimens are rebuilt identically")

for (const phase of [0, 0.05, 0.17, 0.33, 0.5, 0.62, 0.75, 0.91]) {
  const index = glyphAt(steps.length, Math.round(phase * frames), framesPerLetter)

  for (const colors of [lightColors, darkColors]) {
    const frame = composeSpecimen(specimen, index)

    equal(frame.columns, window.columns, "The frame is as wide as the window")
    equal(frame.columnOffset, window.left, "The frame sits where the window is")
    equal(frame.rowOffset, window.top, "The frame starts at the top of the window")
    equal(frame.density.length, window.columns * window.rows, "One density per window cell")
    equal(frame.accents.length, frame.density.length, "One pigment value per window cell")
    assert(
      frame.density.every((value) => Number.isFinite(value) && value >= 0 && value <= 1),
      "Density stays in range",
    )
    assert(
      frame.accents.every((value) => Number.isFinite(value) && value >= 0 && value <= 1),
      "Pigment stays in range",
    )
    assert(
      frame.accents.every((accent, index) => accent === 0 || frame.density[index] > 0),
      "Pigment stays on the type",
    )

    const commands = recordDrawing(frame, colors)
    // What lands on the canvas is what passed the threshold, not every cell the type touched.
    const drawn = commands.filter((command) => command[0] === "fillRect").length
    assert(drawn > frame.density.length * 0.04, `Type covers the window at phase ${phase}`)
    assert(drawn < frame.density.length * 0.85, `Type leaves paper at phase ${phase}`)
    const share = frame.accents.filter((value) => value > 0.15).length / Math.max(1, inkedCells(frame))
    minimumAccentShare = Math.min(minimumAccentShare, share)
    maximumAccentShare = Math.max(maximumAccentShare, share)

    deepEqual(commands, recordDrawing(composeSpecimen(specimen, index), colors), `Deterministic at phase ${phase}`)
    checkedFrames++
  }
}

const opening = composeSpecimen(specimen, 0)
deepEqual(
  recordDrawing(opening, lightColors),
  recordDrawing(composeSpecimen(specimen, glyphAt(steps.length, frames, framesPerLetter)), lightColors),
  "Rendered loop seam",
)
notDeepEqual(
  opening.density,
  composeSpecimen(createSpecimen(steps, grid, stubSampler, 42), 0).density,
  "The seed changes the light",
)

// Each letter is a still, so the variety has to come from its own light and pigment.
for (let index = 1; index < steps.length; index++) {
  const frame = composeSpecimen(specimen, index)
  assert(!same(frame.density, opening.density), `Letter ${index} is lit differently`)
  assert(!same(frame.accents, opening.accents), `Letter ${index} carries its own pigment`)
}

if (minimumAccentShare < 0.08) failures.push(`Pigment share ${(minimumAccentShare * 100).toFixed(1)}% is below 8%`)
if (maximumAccentShare > 0.55) failures.push(`Pigment share ${(maximumAccentShare * 100).toFixed(1)}% exceeds 55%`)
if (cellSize(1080) > 6) failures.push(`Cell ${cellSize(1080)}px is too coarse to hold a glyph edge`)
if ("cell" in props || "pacing" in props) failures.push("Resolution and pacing should be authored, not exposed")
if ("randomizeColors" in props) failures.push("Recoloring should follow the letters, not a button")

// Recoloring rides the loop, so it has to be reproducible from the seed.
deepEqual(getPalettes(steps.length, 11), getPalettes(steps.length, 11), "Seeded palettes")
notDeepEqual(getPalettes(steps.length, 11), getPalettes(steps.length, 42), "The seed changes the palettes")
deepEqual(props.typeface.params.options, typefaceOptions)
deepEqual(props.characters.params.options, characterSetNames)

for (let index = 0; index < 50; index++) {
  const colors = randomizeColors()
  assert(colors.background !== colors.ink && colors.background !== colors.accent)
  deepEqual(
    randomizeColors(createSeededRandom(index)),
    randomizeColors(createSeededRandom(index)),
    "A seeded palette repeats",
  )
}

console.log(
  JSON.stringify(
    {
      frames,
      framesPerLetter,
      steps: steps.length,
      window,
      holdRange: [shortestHold, longestHold],
      accentShareRange: [minimumAccentShare, maximumAccentShare],
      cell: cellSize(1080),
    },
    null,
    2,
  ),
)

if (failures.length > 0) {
  throw new Error(failures.join("\n"))
}

console.log(
  `Checked ${checkedFrames} rendered frames across ${characterSetNames.length} character sets and ${selections.length} typeface selections; pacing, recolouring and loop checks passed.`,
)

function same(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function inkedCells(frame: DitherFrame) {
  return frame.density.filter((value) => value > 0).length
}

type DrawCommand = (string | number)[]
function recordDrawing(frame: DitherFrame, colors: MarkColors) {
  const commands: DrawCommand[] = []
  // A recording Canvas adapter verifies the renderer interface without a browser dependency.
  const context = new Proxy(
    {},
    {
      set(_target, property, value) {
        commands.push([String(property), value])
        return true
      },
      get(_target, property) {
        return (...args: (number | string)[]) => {
          assert(
            args.every((value) => typeof value !== "number" || Number.isFinite(value)),
            "Finite drawing coordinates",
          )
          commands.push([String(property), ...args])
        }
      },
    },
  ) as CanvasRenderingContext2D
  drawBayer(context, frame, cellSize(1080), colors)
  return commands
}

function assert(condition: unknown, message = "Modular type check failed"): asserts condition {
  if (!condition) throw new Error(message)
}

function equal(actual: unknown, expected: unknown, message = "Values must be identical") {
  assert(Object.is(actual, expected), message)
}

function deepEqual(actual: unknown, expected: unknown, message = "Results must match") {
  assert(JSON.stringify(actual) === JSON.stringify(expected), message)
}

function notDeepEqual(actual: unknown, expected: unknown, message = "Results must differ") {
  assert(JSON.stringify(actual) !== JSON.stringify(expected), message)
}
