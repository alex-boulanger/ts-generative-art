export function fillCenteredRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  context.fillRect(Math.round(x - width * 0.5), Math.round(y - height * 0.5), Math.ceil(width), Math.ceil(height))
}
