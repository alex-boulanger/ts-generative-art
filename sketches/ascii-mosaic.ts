import type { Dispose, Props, Rendering, Update } from "@fragment/types"

import { getColor } from "@/lib/palettes"
import { positiveModulo } from "@/lib/noise"
import { clamp } from "@/lib/random"
import { glyphStyles, renderMosaic, type SourceGrid } from "./ascii-mosaic/mosaic"
import { sampleBlobs, samplePhoto } from "./ascii-mosaic/sources"

export const rendering: Rendering = "2d"
export const fps = 30
const cycleDuration = 8
// Sixteen seconds contains whole cycles at every speed, including half speed.
export const duration = 16
export const name = "ASCII Photo Mosaic"
export const buildConfig = { resizing: "window" }

let seed = 17
let photo: HTMLImageElement | undefined
let photoVersion = 0
let uploadVersion = 0
let uploadUrl: string | undefined
let photoMessage = "Upload a photo to make a mosaic"
let sourceCache: { key: string; grid: SourceGrid } | undefined
let artworkCache: { key: string; canvas: HTMLCanvasElement } | undefined

export let props = {
  source: { value: "blobs", params: { options: ["blobs", "photo"] } },
  animate: { value: true, displayName: "animate blobs" },
  blobSpeed: { value: "1x", displayName: "blob speed", params: { options: ["0.5x", "1x", "2x", "4x"] } },
  motionAmount: { value: 100, displayName: "motion amount", params: { min: 0, max: 200, step: 1, suffix: "%" } },
  uploadPhoto: { type: "button", params: { label: "upload photo" }, value: uploadPhoto },
  gridSize: { value: 64, displayName: "grid columns", params: { min: 12, max: 160, step: 1 } },
  borderWidth: { value: 20, displayName: "border width", params: { min: 0, max: 200, step: 1, suffix: "px" } },
  paletteMode: { value: "limited", displayName: "palette mode", params: { options: ["limited", "full"] } },
  textureIntensity: {
    value: 100,
    displayName: "texture intensity",
    params: { min: 0, max: 100, step: 1, suffix: "%" },
  },
  glyphStyle: { value: "mixed", displayName: "glyph style", params: { options: [...glyphStyles] } },
  randomAll: {
    type: "button",
    displayName: "random all",
    params: { label: "random all" },
    value: () => {
      props.motionAmount.value = Math.floor(Math.random() * 201)
      props.textureIntensity.value = Math.floor(Math.random() * 101)
      props.glyphStyle.value = glyphStyles[Math.floor(Math.random() * glyphStyles.length)]
      const modes = props.paletteMode.params.options
      props.paletteMode.value = modes[Math.floor(Math.random() * modes.length)]
    },
  },
  regenerate: {
    type: "button",
    params: { label: "regenerate" },
    value: () => {
      seed += 1 + Math.floor(Math.random() * 100000)
    },
  },
} satisfies Props

export const update: Update<"2d"> = ({ context, width, height, pixelRatio, time = 0, playhead }) => {
  const w = width * pixelRatio
  const h = height * pixelRatio
  if (w <= 0 || h <= 0) return
  context.save()
  context.fillStyle = getColor("white")
  context.fillRect(0, 0, w, h)

  if (props.source.value === "photo" && !photo) {
    context.fillStyle = getColor("black")
    context.font = `${Math.max(12, Math.min(w, h) * 0.022)}px ui-monospace, monospace`
    context.textAlign = "center"
    context.textBaseline = "middle"
    context.fillText(photoMessage, w / 2, h / 2, w * 0.9)
    context.restore()
    return
  }

  const border = Math.max(0, Math.min(200, Number(props.borderWidth.value) || 0))
  const margin = Math.min(border * pixelRatio, Math.max(0, (Math.min(w, h) - 1) / 2))
  const artWidth = w - margin * 2
  const artHeight = h - margin * 2
  const aspect = artWidth / artHeight
  const columns = Math.max(12, Math.min(160, Math.round(Number(props.gridSize.value)) || 64))
  const photoSource = props.source.value === "photo" && photo
  const motionAmount = clamp(Number(props.motionAmount.value) || 0, 0, 200) / 100
  const textureIntensity = clamp(Number(props.textureIntensity.value) || 0, 0, 100) / 100
  const glyphStyle = glyphStyles.find((style) => style === props.glyphStyle.value) ?? "mixed"
  const speed = Number.parseFloat(props.blobSpeed.value) || 1
  const phase =
    props.animate.value && !photoSource && motionAmount > 0
      ? positiveModulo((playhead ?? time / (duration * 1000)) * (duration / cycleDuration) * speed, 1)
      : 0
  const frame = Math.floor(phase * cycleDuration * fps)
  const sourceKey = `${photoSource ? `photo:${photoVersion}` : `blobs:${seed}:${frame}:${motionAmount}`}:${columns}:${aspect}`
  if (sourceCache?.key !== sourceKey) {
    sourceCache = {
      key: sourceKey,
      grid: photoSource
        ? samplePhoto(photoSource, columns, aspect)
        : sampleBlobs(columns, seed, aspect, frame / (cycleDuration * fps), motionAmount),
    }
  }
  const key = `${sourceKey}:${seed}:${props.paletteMode.value}:${textureIntensity}:${glyphStyle}`
  if (artworkCache?.key !== key) {
    artworkCache = {
      key,
      canvas: renderMosaic(sourceCache.grid, seed, props.paletteMode.value === "full", artworkCache?.canvas, {
        textureIntensity,
        glyphStyle,
      }),
    }
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(artworkCache.canvas, margin, margin, artWidth, artHeight)
  context.restore()
}

function uploadPhoto() {
  const input = document.createElement("input")
  input.type = "file"
  input.accept = "image/*"
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return
    const version = ++uploadVersion
    if (uploadUrl) URL.revokeObjectURL(uploadUrl)
    const url = URL.createObjectURL(file)
    uploadUrl = url
    const image = new Image()
    photo = undefined
    photoMessage = "Loading photo…"
    props.source.value = "photo"
    image.onload = () => {
      URL.revokeObjectURL(url)
      if (version !== uploadVersion) return
      uploadUrl = undefined
      photo = image
      photoVersion += 1
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      if (version !== uploadVersion) return
      uploadUrl = undefined
      photoMessage = "Could not read this image. Upload a PNG, JPEG, or WebP."
    }
    image.src = url
  }
  input.click()
}

export const dispose: Dispose = () => {
  uploadVersion += 1
  if (uploadUrl) URL.revokeObjectURL(uploadUrl)
  uploadUrl = undefined
}
