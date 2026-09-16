import assert from "node:assert/strict"

// Run against `bun dev modular-type-writer`. Point PLAYWRIGHT_MODULE at an
// existing playwright-core installation when it isn't installed in this repo.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright-core")
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
})

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(process.env.WRITER_URL ?? "http://localhost:3000", { waitUntil: "networkidle" })
  const canvas = page.locator(".sketch-renderer canvas").first()
  const snapshot = () => canvas.evaluate((element) => element.toDataURL())
  await canvas.waitFor({ state: "visible" })
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".sketch-renderer canvas")
    return canvas?.getContext("2d")?.getImageData(0, 0, 1, 1).data[3] === 255
  })

  const original = await snapshot()
  await page.waitForTimeout(150)
  assert.ok((await snapshot()) === original, "Composition must remain still between refreshes")

  // A canvas dimension assignment clears its bitmap even if the size is unchanged.
  // Export invokes the draw hook directly; the live monitor must recover on its own.
  await canvas.evaluate((element) => {
    element.width = element.width
  })
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector(".sketch-renderer canvas")
      return canvas?.getContext("2d")?.getImageData(0, 0, 1, 1).data[3] === 255
    },
    null,
    { timeout: 2000 },
  )
  assert.ok((await snapshot()) === original, "Preview must repaint the same composition after a canvas reset")

  const text = page.locator("textarea").first()
  await text.fill("TEST\nGRID")
  await text.blur() // Fragment commits textarea changes on blur.
  await page.waitForTimeout(150)
  const edited = await snapshot()
  assert.ok(edited !== original, "Committing text must redraw the preview")

  const cols = page.locator(".field").filter({ has: page.locator(".field__label", { hasText: /^cols$/ }) })
  await cols.locator("input").fill("2")
  await cols.locator("input").press("Enter")
  await page.waitForTimeout(150)
  const wrapped = await snapshot()
  assert.ok(wrapped !== edited, "Changing columns must redraw the grid")

  await page.getByRole("button", { name: "randomize palette", exact: true }).click()
  await page.waitForTimeout(150)
  assert.ok((await snapshot()) !== wrapped, "Palette button must recolor the preview")
  assert.deepEqual(errors, [], "Browser must not report runtime errors")
  console.log("Passed: visible preview, static composition, canvas recovery, text, columns and palette.")
} finally {
  await browser.close()
}
