import type { Props, Rendering, Update } from "@fragment/types"

import { landscapeNames, resolveLandscape } from "./dithered-landscape/landscapes"
import { modeNames, modes, resolveMode } from "./dithered-landscape/modes"
import { initialColors, randomizeColors } from "./dithered-landscape/palette"
import { createLandscapeScene } from "./dithered-landscape/scene"

export { getSketchDiagnostics } from "./dithered-landscape/diagnostics"

export const rendering: Rendering = "2d"
export const fps = 30
export const duration = 8
export const name = "Grey Without Grey"
export const buildConfig = { resizing: "window" }

let colors = initialColors()
let currentScene: { key: string; scene: ReturnType<typeof createLandscapeScene> } | undefined

export let props = {
  mode: { value: "bayer", params: { options: modeNames } },
  randomizeColors: {
    value: () => {
      colors = randomizeColors()
    },
    params: { label: "randomize colors" },
    type: "button",
  },
  landscape: { value: "ridges", params: { options: landscapeNames } },
  seed: { value: 17, params: { min: 0, max: 999, step: 1 } },
  randomizeTerrain: {
    value: () => {
      props.landscape.value = landscapeNames[Math.floor(Math.random() * landscapeNames.length)]
      props.seed.value = Math.floor(Math.random() * 1000)
    },
    params: { label: "randomize terrain" },
    type: "button",
  },
} satisfies Props

export const update: Update<"2d"> = ({ context, width, height, pixelRatio, time, playhead }) => {
  const w = width * pixelRatio
  const h = height * pixelRatio
  if (w <= 0 || h <= 0) return
  const mode = modes[resolveMode(String(props.mode.value))]
  const cell = mode.cellSize(Math.min(w, h))
  const landscape = resolveLandscape(String(props.landscape.value))
  const seed = Number(props.seed.value)
  const key = `${landscape}:${seed}`
  if (currentScene?.key !== key) currentScene = { key, scene: createLandscapeScene(landscape, seed) }
  const phase = playhead ?? ((time / 1000) % duration) / duration
  const frame = currentScene.scene.prepareFrame(
    { columns: Math.ceil(w / cell), rows: Math.ceil(h / cell), aspect: w / h },
    phase,
    colors.lightOnDark,
  )

  context.save()
  context.fillStyle = colors.background
  context.fillRect(0, 0, w, h)
  context.imageSmoothingEnabled = false
  mode.draw(context, frame, cell, colors)
  context.restore()
}
