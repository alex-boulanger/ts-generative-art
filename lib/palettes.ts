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
