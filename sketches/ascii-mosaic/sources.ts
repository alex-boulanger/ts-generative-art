import { getColor } from "@/lib/palettes"
import { createBlobScene } from "./blobs"
import type { Sample, SourceGrid } from "./mosaic"

export function gridSize(columns: number, aspect: number) {
  return { columns, rows: Math.max(1, Math.min(1000, Math.round(columns / aspect / 1.5))), aspect }
}

export function samplePhoto(
  image: HTMLImageElement,
  columns: number,
  aspect = image.naturalWidth / image.naturalHeight,
): SourceGrid {
  const grid = gridSize(columns, aspect)
  const canvas = document.createElement("canvas")
  // Average sixteen samples per tile, rather than aliasing at its centre.
  const scale = 4
  canvas.width = grid.columns * scale
  canvas.height = grid.rows * scale
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Photo sampling needs a 2d context")
  context.fillStyle = getColor("white")
  context.fillRect(0, 0, canvas.width, canvas.height)
  // Cover the framed area with a centred crop, preserving the photo's proportions.
  const cropWidth = Math.min(image.naturalWidth, image.naturalHeight * aspect)
  const cropHeight = cropWidth / aspect
  context.drawImage(
    image,
    (image.naturalWidth - cropWidth) / 2,
    (image.naturalHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const samples: Sample[] = []
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      let red = 0
      let green = 0
      let blue = 0
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const offset = ((row * scale + y) * canvas.width + column * scale + x) * 4
          red += data[offset]
          green += data[offset + 1]
          blue += data[offset + 2]
        }
      }
      const divisor = scale * scale * 255
      samples.push({ red: red / divisor, green: green / divisor, blue: blue / divisor })
    }
  }
  return { ...grid, samples }
}

export function sampleBlobs(columns: number, seed: number, aspect = 3 / 2, playhead = 0, motionAmount = 1): SourceGrid {
  const grid = gridSize(columns, aspect)
  const scene = createBlobScene(seed, aspect, playhead, motionAmount)
  const samples = Array.from({ length: grid.columns * grid.rows }, (_, index) =>
    scene.sample(((index % grid.columns) + 0.5) / grid.columns, (Math.floor(index / grid.columns) + 0.5) / grid.rows),
  )
  return { ...grid, samples }
}
