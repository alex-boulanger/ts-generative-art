import type { MarkColors } from "./marks"
import { getPreset } from "./presets"

const color = {
  blue: ["#0000FF", "#2424FF", "#4A4AFF", "#7676FF", "#A3A3FF"],
  red: ["#FF0033", "#FF335C", "#FF5C7D", "#FF859E", "#FFADBF"],
  orange: ["#FF5A00", "#FF7524", "#FF914A", "#FFB076", "#FFD0A3"],
  green: ["#00A86B", "#24B980", "#4AC996", "#76DAAF", "#A3EBCB"],
}

const ink = {
  dark: "#000000",
  mid: "#444444",
  light: "#FFFFFF",
}

const greyscale = [
  "#000000",
  "#1C1C1C",
  "#383838",
  "#555555",
  "#717171",
  "#8E8E8E",
  "#AAAAAA",
  "#C6C6C6",
  "#E3E3E3",
  "#FFFFFF",
]

export const colorNames = ["black", "white", "grey", "blue", "red", "orange", "green"] as const

export const palette = {
  color,
  ink,
  greyscale,
}

export function getColor(name: string, intensity = 0) {
  const index = Math.max(0, Math.min(4, Math.floor(intensity)))

  if (name === "black") return ink.dark
  if (name === "white") return ink.light
  if (name === "grey") return greyscale[Math.min(index * 2 + 1, 8)]
  if (name === "blue") return color.blue[index]
  if (name === "red") return color.red[index]
  if (name === "orange") return color.orange[index]
  if (name === "green") return color.green[index]
  return ink.light
}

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

/** Pass a seeded random to keep a composition reproducible; Math.random gives a fresh palette. */
export function randomizeColors(random: () => number = Math.random): MarkColors {
  const background = randomItem(paletteSwatches, random)
  const inkCandidates = paletteSwatches.filter((swatch) => contrastRatio(background.color, swatch.color) >= 4.5)
  const ink = randomItem(inkCandidates, random)
  const accentCandidates = paletteSwatches.filter(
    (swatch) =>
      swatch.color !== ink.color &&
      contrastRatio(background.color, swatch.color) >= 2.2 &&
      colorDistance(ink.color, swatch.color) >= 90,
  )
  const accent = randomItem(accentCandidates.length > 0 ? accentCandidates : inkCandidates, random)

  return resolveColors(background.value, ink.value, accent.value)
}

/**
 * A chain of palettes where each one differs from the one before by a single role.
 * Stepping one colour at a time keeps a recolouring sequence readable: the eye follows
 * what changed instead of re-reading the whole image. The background takes every other
 * turn, so the ground of the image changes at half the rate of the marks on it.
 */
export function createPaletteWalk(length: number, random: () => number): MarkColors[] {
  const walk = [openWalk(random)]

  while (walk.length < length) {
    walk.push(stepColor(walk[walk.length - 1], roleOrder[walk.length % roleOrder.length], random))
  }

  return walk
}

const roles = ["background", "ink", "accent"] as const
const roleOrder = ["background", "ink", "background", "accent"] as const

/** Start somewhere every role can still move from, or the walk can stall on its first turn. */
function openWalk(random: () => number) {
  let colors = randomizeColors(random)

  for (let attempt = 0; attempt < 20 && !roles.every((role) => canMove(colors, role)); attempt++) {
    colors = randomizeColors(random)
  }

  return colors
}

function stepColor(colors: MarkColors, role: (typeof roleOrder)[number], random: () => number): MarkColors {
  // Excluding the colour in place is what makes a turn a change rather than a re-roll.
  const options = paletteSwatches.filter((swatch) => swatch.color !== colors[role] && holds(step(colors, role, swatch)))
  // A step also has to leave every role somewhere to go, or a later turn has no move at all.
  const open = options.filter((swatch) => roles.every((next) => canMove(step(colors, role, swatch), next)))
  const candidates = open.length > 0 ? open : options
  if (candidates.length === 0) return colors

  return step(colors, role, randomItem(candidates, random))
}

function step(colors: MarkColors, role: (typeof roleOrder)[number], swatch: Swatch): MarkColors {
  const stepped = { ...colors, [role]: swatch.color }
  return { ...stepped, lightOnDark: colorLuminance(stepped.background) < 0.42 }
}

function canMove(colors: MarkColors, role: (typeof roles)[number]) {
  return paletteSwatches.some((swatch) => swatch.color !== colors[role] && holds(step(colors, role, swatch)))
}

/** The same limits randomizeColors works to, so a single step can never break the reading. */
function holds({ background, ink, accent }: MarkColors) {
  return (
    contrastRatio(background, ink) >= 4.5 &&
    contrastRatio(background, accent) >= 2.2 &&
    colorDistance(ink, accent) >= 90
  )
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

const luminances = new Map<string, number>()

function colorLuminance(hex: string) {
  const known = luminances.get(hex)
  if (known !== undefined) return known
  const value = measureLuminance(hex)
  luminances.set(hex, value)
  return value
}

function measureLuminance(hex: string) {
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

function randomItem<T>(items: T[], random: () => number) {
  return items[Math.floor(random() * items.length)]
}
