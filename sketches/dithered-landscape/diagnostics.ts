import { pickGlyph } from "@/lib/marks"
import { createLandscapeScene } from "./scene"
import { resolveLandscape } from "./landscapes"
import { modes } from "./modes"

export function getSketchDiagnostics(landscape: string, seed: number, playhead: number) {
  const side = 1024
  const { samples, density, accents, columns } = createLandscapeScene(resolveLandscape(landscape), seed).prepareFrame(
    { columns: 48, rows: 48, aspect: 1 },
    playhead,
  )
  const glyphs = new Map<string, number>()
  let terrainCells = 0
  let accentWeight = 0

  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index]
    if (!sample.hit) continue

    terrainCells++
    const glyph = pickGlyph(sample, density[index])
    glyphs.set(glyph, (glyphs.get(glyph) ?? 0) + 1)
    accentWeight += accents[index]
  }

  const dominantGlyphShare = Math.max(...glyphs.values()) / Math.max(1, terrainCells)

  return {
    glyphCount: glyphs.size,
    dominantGlyphShare,
    accentCoverage: accentWeight / Math.max(1, terrainCells),
    terrainCoverage: terrainCells / samples.length,
    accentContinuity: getAccentContinuity(
      accents.map((value) => value > 0.15),
      columns,
    ),
    ditherCell: modes.bayer.cellSize(side),
    asciiCell: modes.ascii.cellSize(side),
  }
}

export function getAccentContinuity(accents: readonly boolean[], columns: number) {
  let accentCells = 0
  let connectedCells = 0

  for (let index = 0; index < accents.length; index++) {
    if (!accents[index]) continue
    accentCells++
    const column = index % columns
    const connected =
      (column > 0 && accents[index - 1]) ||
      (column < columns - 1 && accents[index + 1]) ||
      (index >= columns && accents[index - columns]) ||
      (index + columns < accents.length && accents[index + columns])
    if (connected) connectedCells++
  }

  return connectedCells / Math.max(1, accentCells)
}
