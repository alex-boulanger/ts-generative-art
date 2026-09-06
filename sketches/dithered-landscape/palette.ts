import { colorNames, getColor } from "@/lib/palettes"
import { getPreset } from "@/lib/presets"
import type { MarkColors } from "@/lib/marks"

const toneByName: Record<string, number> = {
  vivid: 0,
  strong: 1,
  medium: 2,
  soft: 3,
  pale: 4,
}

const toneNames = Object.keys(toneByName)

type Swatch = {
  value: string
  color: string
}

const paletteSwatches = createSwatches()

export function initialColors(): MarkColors {
  return resolveColors("white:vivid", "black:vivid", "blue:vivid")
}

function resolveColors(background: string, ink: string, accent: string): MarkColors {
  const color = getSwatchColor(background)
  return {
    background: color,
    ink: getSwatchColor(ink),
    accent: getSwatchColor(accent),
    lightOnDark: colorLuminance(color) < 0.42,
  }
}

export function randomizeColors(): MarkColors {
  const background = randomItem(paletteSwatches)
  const inkCandidates = paletteSwatches.filter((swatch) => contrastRatio(background.color, swatch.color) >= 4.5)
  const ink = randomItem(inkCandidates)
  const accentCandidates = paletteSwatches.filter(
    (swatch) =>
      swatch.color !== ink.color &&
      contrastRatio(background.color, swatch.color) >= 2.2 &&
      colorDistance(ink.color, swatch.color) >= 90,
  )
  const accent = randomItem(accentCandidates.length > 0 ? accentCandidates : inkCandidates)

  return resolveColors(background.value, ink.value, accent.value)
}

function createSwatches(): Swatch[] {
  const swatches = colorNames.flatMap((name) =>
    toneNames.map((tone): Swatch => ({
      value: `${name}:${tone}`,
      color: getColor(name, getPreset(toneByName, tone)),
    })),
  )

  const colors = new Set<string>()
  return swatches.filter((swatch) => {
    if (colors.has(swatch.color)) return false
    colors.add(swatch.color)
    return true
  })
}

function getSwatchColor(value: string) {
  return paletteSwatches.find((swatch) => swatch.value === value)?.color ?? getColor("white")
}

function colorLuminance(hex: string) {
  const channels = hex.match(/[a-f\d]{2}/gi)?.map((channel) => Number.parseInt(channel, 16) / 255)

  if (!channels || channels.length < 3) return 1

  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )

  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

function contrastRatio(a: string, b: string) {
  const lighter = Math.max(colorLuminance(a), colorLuminance(b))
  const darker = Math.min(colorLuminance(a), colorLuminance(b))
  return (lighter + 0.05) / (darker + 0.05)
}

function colorDistance(a: string, b: string) {
  const first = colorChannels(a)
  const second = colorChannels(b)
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2])
}

function colorChannels(hex: string): [number, number, number] {
  const channels = hex.match(/[a-f\d]{2}/gi)?.map((channel) => Number.parseInt(channel, 16))
  return channels?.length === 3 ? [channels[0], channels[1], channels[2]] : [255, 255, 255]
}

function randomItem<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)]
}
