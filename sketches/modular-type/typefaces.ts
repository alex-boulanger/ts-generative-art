export type Typeface = { family: string; label: string; url: string }

/**
 * Both files carry a generated family name, so each one is registered under a stable
 * name the canvas can ask for.
 */
export const typefaces = {
  "01": {
    family: "ModularTypeOne",
    label: "MODULAR TYPE 01",
    url: new URL("../../fonts/modular-type-01.otf", import.meta.url).href,
  },
  "02": {
    family: "ModularTypeTwo",
    label: "MODULAR TYPE 02",
    url: new URL("../../fonts/modular-type-02.otf", import.meta.url).href,
  },
} satisfies Record<string, Typeface>

export type TypefaceName = keyof typeof typefaces
export const typefaceNames = Object.keys(typefaces) as TypefaceName[]
export const typefaceOptions = ["both", ...typefaceNames]

let registration: Promise<void> | undefined

export function loadTypefaces() {
  registration ??= Promise.all(Object.values(typefaces).map(register)).then(() => undefined)
  return registration
}

async function register(typeface: Typeface) {
  const face = new FontFace(typeface.family, `url(${typeface.url})`)
  await face.load()
  document.fonts.add(face)
}
