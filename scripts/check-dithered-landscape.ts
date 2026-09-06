import { createAccentField } from "../sketches/dithered-landscape/accents"
import { createHeightfieldSampler } from "../lib/heightfield"
import { pickGlyph, type MarkColors, type MarkFrame } from "../lib/marks"
import { landscapeNames, landscapes, deriveComposition } from "../sketches/dithered-landscape/landscapes"
import { modeNames, modes, type ModeName } from "../sketches/dithered-landscape/modes"
import { createLandscapeScene } from "../sketches/dithered-landscape/scene"
import { initialColors, randomizeColors } from "../sketches/dithered-landscape/palette"
import { getSketchDiagnostics, props } from "../sketches/dithered-landscape"

const failures: string[] = []
const phases = [0, 0.25, 0.5, 0.75]
let minimumDuneAccent = Number.POSITIVE_INFINITY
let minimumGlyphCount = Number.POSITIVE_INFINITY
let maximumDominantGlyphShare = 0
let minimumTerrainCoverage = Number.POSITIVE_INFINITY
let maximumTerrainCoverage = 0
let minimumAccentContinuity = Number.POSITIVE_INFINITY

for (let seed = 0; seed < 20; seed++) {
  for (const landscape of ["ridges", "dunes", "faults"]) {
    const composition = getSketchDiagnostics(landscape, seed, 0.25)
    minimumTerrainCoverage = Math.min(minimumTerrainCoverage, composition.terrainCoverage)
    maximumTerrainCoverage = Math.max(maximumTerrainCoverage, composition.terrainCoverage)
    minimumAccentContinuity = Math.min(minimumAccentContinuity, composition.accentContinuity)
  }

  for (const phase of phases) {
    const dunes = getSketchDiagnostics("dunes", seed, phase)
    minimumDuneAccent = Math.min(minimumDuneAccent, dunes.accentCoverage)
  }

  const ascii = getSketchDiagnostics("ridges", seed, 0.25)
  minimumGlyphCount = Math.min(minimumGlyphCount, ascii.glyphCount)
  maximumDominantGlyphShare = Math.max(maximumDominantGlyphShare, ascii.dominantGlyphShare)
}

const resolution = getSketchDiagnostics("ridges", 17, 0.25)

if ("resolution" in props) failures.push("Resolution should be authored per mode, not exposed")
if ("motion" in props) failures.push("Motion should be fixed to the authored slow loop")
if ("accentAmount" in props) failures.push("Accent amount should be fixed to the authored bold treatment")
if (minimumGlyphCount < 24) failures.push(`ASCII glyph count ${minimumGlyphCount} is below 24`)
if (maximumDominantGlyphShare > 0.2) {
  failures.push(`ASCII dominant glyph share ${(maximumDominantGlyphShare * 100).toFixed(1)}% exceeds 20%`)
}
if (minimumDuneAccent < 0.008) {
  failures.push(`Dune accent coverage ${(minimumDuneAccent * 100).toFixed(2)}% is below 0.8%`)
}
if (minimumTerrainCoverage < 0.4 || maximumTerrainCoverage > 0.7) {
  failures.push(
    `Terrain coverage range ${(minimumTerrainCoverage * 100).toFixed(1)}–${(maximumTerrainCoverage * 100).toFixed(1)}% falls outside 40–70%`,
  )
}
if (minimumAccentContinuity < 0.7) {
  failures.push(`Accent continuity ${(minimumAccentContinuity * 100).toFixed(1)}% is below 70%`)
}
if (resolution.ditherCell > 4) failures.push(`Dither cell ${resolution.ditherCell}px is larger than 4px`)
if (resolution.asciiCell < 18) failures.push(`ASCII cell ${resolution.asciiCell}px is smaller than 18px`)

console.log(
  JSON.stringify(
    {
      minimumGlyphCount,
      maximumDominantGlyphShare,
      minimumDuneAccent,
      terrainCoverageRange: [minimumTerrainCoverage, maximumTerrainCoverage],
      minimumAccentContinuity,
      ditherCell: resolution.ditherCell,
      asciiCell: resolution.asciiCell,
    },
    null,
    2,
  ),
)

if (failures.length > 0) {
  throw new Error(failures.join("\n"))
}

// Pin the original composition baseline as well as the broader artistic limits above.
deepEqual(
  [minimumTerrainCoverage, maximumTerrainCoverage],
  [0.4518229166666667, 0.6458333333333334],
  "The original landscapes changed during extraction",
)

const lightColors = initialColors()
const darkColors: MarkColors = { background: "#111111", ink: "#ffffff", accent: "#ff8833", lightOnDark: true }
const grid = { columns: 48, rows: 48, aspect: 1 }
let checkedFrames = 0

for (const landscape of landscapeNames) {
  for (const seed of [0, 7, 17, 42, 999]) {
    const scene = createLandscapeScene(landscape, seed)
    const first = scene.prepareFrame(grid, 0)
    deepEqual(first, createLandscapeScene(landscape, seed).prepareFrame(grid, 0), `${landscape}: deterministic seed`)
    deepEqual(first, scene.prepareFrame(grid, 1), `${landscape}: seamless loop`)
    equal(first.samples, scene.prepareFrame(grid, 0.5).samples, `${landscape}: animation reuses geometry`)
    equal(first.accents, scene.prepareFrame(grid, 0.5).accents, `${landscape}: pigment stays anchored during animation`)
    equal(first.accents, scene.prepareFrame(grid, 0.5, true).accents, `${landscape}: recoloring preserves pigment`)
    equal(first.samples, scene.prepareFrame(grid, 0.5, true).samples, `${landscape}: recoloring reuses geometry`)
    notDeepEqual(
      first.samples,
      createLandscapeScene(landscape, seed + 1).prepareFrame(grid, 0).samples,
      `${landscape}: seed changes geometry`,
    )

    for (const sample of first.samples) {
      assert(
        Object.values(sample)
          .filter((value) => typeof value === "number")
          .every(Number.isFinite),
      )
      assert(Object.values(sample.normal).every(Number.isFinite))
      assert(Math.abs(Math.hypot(sample.normal.x, sample.normal.y, sample.normal.z) - 1) < 1e-10)
    }
    for (const phase of phases) {
      for (const colors of [lightColors, darkColors]) {
        const frame = scene.prepareFrame(grid, phase, colors.lightOnDark)
        assert(frame.density.every((value) => Number.isFinite(value) && value >= 0 && value <= 1))
        assert(
          frame.accents.every((accent, index) => !accent || frame.samples[index].hit),
          "Accents stay on terrain",
        )
        assert(
          frame.accents.every((value) => Number.isFinite(value) && value >= 0 && value <= 1),
          "Finite pigment coverage",
        )
        assert(frame.accents.some(Boolean), `${landscape}: visible accents at phase ${phase}`)
        if (phase === 0) {
          const noPigment = { ...frame, accents: frame.accents.map(() => 0) }
          const pixels = (f: MarkFrame) =>
            recordDrawing("bayer", f, colors).filter((command) => command[0] === "fillRect")
          deepEqual(pixels(frame), pixels(noPigment), "Pigment colors existing dither pixels without filling gaps")
        }
        for (const mode of modeNames) {
          const commands = recordDrawing(mode, frame, colors)
          assert(commands.length > 0, `${landscape}/${mode}: visible marks`)
          if (phase === 0) {
            deepEqual(
              commands,
              recordDrawing(mode, scene.prepareFrame(grid, 1, colors.lightOnDark), colors),
              `${landscape}/${mode}: rendered loop seam`,
            )
          }
          checkedFrames++
        }
      }
    }
    for (const aspect of [0.65, 1.6]) {
      const resized = scene.prepareFrame({ ...grid, aspect }, 0.25)
      notEqual(first.samples, resized.samples, "Aspect changes invalidate geometry")
      const coverage = resized.samples.filter((sample) => sample.hit).length / resized.samples.length
      assert(coverage > 0.35 && coverage < 0.75, `${landscape}: composition survives resizing`)
    }
  }
}

// A simple plane gives an independent oracle for the shared ray sampler.
let heightCalls = 0
const camera = { origin: { x: 0, y: 1.72, z: -3.4 }, horizon: 0.25, view: 1.02, focalShift: 0 }
const samplePlane = createHeightfieldSampler(() => {
  heightCalls++
  return 0
}, camera)
const plane = samplePlane(grid)
const calls = heightCalls
equal(samplePlane({ ...grid }), plane)
equal(heightCalls, calls, "Cached sampling does not call the height function")
notEqual(samplePlane({ ...grid, aspect: 1.0001 }), plane, "Small aspect changes must invalidate the cache")
equal(samplePlane({ ...grid, columns: 32 }).length, 32 * grid.rows)
equal(samplePlane({ ...grid, rows: 32 }).length, grid.columns * 32)
for (const sample of plane.filter((sample) => sample.hit)) {
  equal(sample.elevation, 0)
  deepEqual(sample.normal, { x: 0, y: 1, z: 0 })
  assert(
    Math.abs(sample.distance - camera.origin.y / -sample.skyY) < 0.02,
    "Intersection agrees with the analytic plane",
  )
}

// Constant shading on a flat surface must still have local character variety.
const flatSamples = plane.filter((sample) => sample.hit)
for (const [density, minimum] of [
  [0.2, 4],
  [0.34, 7],
  [0.5, 11],
  [0.7, 10],
  [0.9, 8],
]) {
  const glyphs = flatSamples.map((sample) => pickGlyph(sample, density))
  assert(new Set(glyphs).size >= minimum, `ASCII variety within the ${density} shade band`)
  deepEqual(
    glyphs,
    flatSamples.map((sample) => pickGlyph(sample, density)),
    "Glyph variants stay anchored",
  )
  const repeated = glyphs.filter((glyph, index) => index > 0 && glyph === glyphs[index - 1]).length
  assert(repeated / glyphs.length < 0.3, "Flat surfaces must not turn into repeated-glyph stripes")
}

// A flat plane has no ridges or creases: it must still carry irregular pigment.
const pigment = createAccentField(plane, 17, { scale: 0.65, stretch: 0.9 })
deepEqual(pigment, createAccentField(plane, 17, { scale: 0.65, stretch: 0.9 }), "Pigment is seeded")
notDeepEqual(pigment, createAccentField(plane, 42, { scale: 0.65, stretch: 0.9 }), "Different seeds relocate pigment")
const interior = plane
  .map((sample, index) =>
    sample.hit && index >= grid.columns && plane[index - grid.columns].hit ? pigment[index] : undefined,
  )
  .filter((value): value is number => value !== undefined)
assert(
  interior.filter((value) => value > 0.15).length > interior.length * 0.05,
  "Pigment reaches broad surface interiors",
)
assert(interior.filter((value) => value === 0).length > interior.length * 0.5, "Pigment stays in distinct patches")
assert(
  interior.some((value) => value > 0 && value < 0.5),
  "Pigment has worn borders",
)
assert(
  interior.some((value) => value > 0.6),
  "Pigment has stronger cores",
)

for (let seed = 0; seed < 20; seed++) {
  for (const name of ["canyon", "caldera"] as const) {
    const diagnostics = getSketchDiagnostics(name, seed, 0.25)
    assert(diagnostics.terrainCoverage >= 0.4 && diagnostics.terrainCoverage <= 0.7, `${name}: authored coverage`)
    assert(diagnostics.accentContinuity >= 0.7, `${name}: connected accents`)
    const height = landscapes[name].createHeight(seed, deriveComposition(seed, name).relief)
    for (let z = -3; z <= 10; z += 0.5) for (let x = -6; x <= 6; x += 0.5) assert(Number.isFinite(height(x, z)))
    if (name === "canyon") {
      const valley = Math.min(...Array.from({ length: 41 }, (_, i) => height(-1 + i * 0.05, 3)))
      assert(Math.min(height(-3, 3), height(3, 3)) - valley > 0.6, "Canyon has two elevated banks")
    } else {
      const crossSection = Array.from({ length: 121 }, (_, i) => height(-3 + i * 0.05, 3))
      assert(Math.max(...crossSection.slice(0, 60)) - height(0, 3) > 0.5, "Caldera has a left rim")
      assert(Math.max(...crossSection.slice(60)) - height(0, 3) > 0.5, "Caldera has a right rim")
    }
  }
}

for (let i = 0; i < 50; i++) {
  const colors = randomizeColors()
  assert(colors.background !== colors.ink && colors.background !== colors.accent)
}
deepEqual(props.mode.params.options, modeNames)
deepEqual(props.landscape.params.options, landscapeNames)
console.log(
  `Checked ${checkedFrames} rendered frames across ${modeNames.length} modes and ${landscapeNames.length} landscapes; sampler and loop checks passed.`,
)

type DrawCommand = (string | number)[]
function recordDrawing(mode: ModeName, frame: MarkFrame, colors: MarkColors) {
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
        if (property === "measureText") {
          return (glyph: string) => {
            commands.push(["measureText", glyph])
            return {
              actualBoundingBoxLeft: 5,
              actualBoundingBoxRight: 5,
              actualBoundingBoxAscent: 9,
              actualBoundingBoxDescent: 3,
            }
          }
        }
        return (...args: (number | string)[]) => {
          assert(
            args.every((value) => typeof value !== "number" || Number.isFinite(value)),
            `${mode}: finite drawing coordinates`,
          )
          commands.push([String(property), ...args])
        }
      },
    },
  ) as CanvasRenderingContext2D
  modes[mode].draw(context, frame, modes[mode].cellSize(1024), colors)
  return commands
}

function assert(condition: unknown, message = "Landscape check failed"): asserts condition {
  if (!condition) throw new Error(message)
}

function equal(actual: unknown, expected: unknown, message = "Values must be identical") {
  assert(Object.is(actual, expected), message)
}

function notEqual(actual: unknown, expected: unknown, message = "Values must differ") {
  assert(!Object.is(actual, expected), message)
}

function deepEqual(actual: unknown, expected: unknown, message = "Results must match") {
  assert(JSON.stringify(actual) === JSON.stringify(expected), message)
}

function notDeepEqual(actual: unknown, expected: unknown, message = "Results must differ") {
  assert(JSON.stringify(actual) !== JSON.stringify(expected), message)
}
