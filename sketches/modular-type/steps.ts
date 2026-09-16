import { typefaceNames, typefaces, type Typeface, type TypefaceName } from "./typefaces"

export type GlyphStep = { character: string; typeface: Typeface }

/** Only characters both fonts draw: no spaces, so every step of the loop shows a mark. */
const characterSets = {
  letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  figures: "0123456789!,-.?",
  full: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!,-.?",
}

export type CharacterSetName = keyof typeof characterSets
export const characterSetNames = Object.keys(characterSets) as CharacterSetName[]

export function resolveCharacterSet(name: string): CharacterSetName {
  return Object.hasOwn(characterSets, name) ? (name as CharacterSetName) : "letters"
}

/** One typeface reads as a specimen; both read as a comparison, the second set answering the first. */
export function createSteps(characters: string, typeface: string): GlyphStep[] {
  const names: TypefaceName[] = typefaceNames.includes(typeface as TypefaceName)
    ? [typeface as TypefaceName]
    : typefaceNames

  return names.flatMap((name) =>
    [...characterSets[resolveCharacterSet(characters)]].map((character) => ({
      character,
      typeface: typefaces[name],
    })),
  )
}
