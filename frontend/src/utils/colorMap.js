const COLOR_STOPS = [
  { pos: 0.0, r: 0, g: 0, b: 51 },
  { pos: 0.15, r: 0, g: 0, b: 255 },
  { pos: 0.35, r: 0, g: 255, b: 255 },
  { pos: 0.55, r: 0, g: 255, b: 0 },
  { pos: 0.75, r: 255, g: 255, b: 0 },
  { pos: 0.90, r: 255, g: 136, b: 0 },
  { pos: 1.0, r: 255, g: 0, b: 0 },
]

function lerp(a, b, t) {
  return a + (b - a) * t
}

export function amplitudeToColor(amplitude, maxAmplitude = 65535) {
  const ratio = Math.max(0, Math.min(1, amplitude / maxAmplitude))

  let i = 0
  for (i = 0; i < COLOR_STOPS.length - 1; i++) {
    if (ratio <= COLOR_STOPS[i + 1].pos) break
  }

  const lower = COLOR_STOPS[i]
  const upper = COLOR_STOPS[Math.min(i + 1, COLOR_STOPS.length - 1)]
  const range = upper.pos - lower.pos
  const t = range > 0 ? (ratio - lower.pos) / range : 0

  const r = Math.round(lerp(lower.r, upper.r, t))
  const g = Math.round(lerp(lower.g, upper.g, t))
  const b = Math.round(lerp(lower.b, upper.b, t))

  return [r, g, b]
}
