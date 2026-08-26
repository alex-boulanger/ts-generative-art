export function getPreset(options: Record<string, number>, name: string) {
  return options[name] ?? options.normal ?? 1
}
