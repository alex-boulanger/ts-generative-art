import { drawAscii, drawBayer, type MarkRenderer } from "@/lib/marks"

type ModeDefinition = { cellSize: (side: number) => number; draw: MarkRenderer }

export const modes = {
  bayer: { cellSize: (side) => Math.max(2, Math.round(side * 0.0033)), draw: drawBayer },
  ascii: { cellSize: (side) => Math.max(12, Math.round(side * 0.018)), draw: drawAscii },
} satisfies Record<string, ModeDefinition>

export type ModeName = keyof typeof modes
export const modeNames = Object.keys(modes) as ModeName[]
export function resolveMode(name: string): ModeName {
  return Object.hasOwn(modes, name) ? (name as ModeName) : "bayer"
}
