export type Vec2 = {
  x: number
  y: number
}

export type Vec3 = Vec2 & {
  z: number
}

export function rotateX(point: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)

  return {
    x: point.x,
    y: point.y * c - point.z * s,
    z: point.y * s + point.z * c,
  }
}

export function rotateY(point: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)

  return {
    x: point.x * c + point.z * s,
    y: point.y,
    z: -point.x * s + point.z * c,
  }
}

export function rotateZ(point: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)

  return {
    x: point.x * c - point.y * s,
    y: point.x * s + point.y * c,
    z: point.z,
  }
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z,
  }
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

export function dot(a: Vec3, b: Vec3) {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function normalize(vector: Vec3): Vec3 {
  const length = Math.hypot(vector.x, vector.y, vector.z) || 1

  return {
    x: vector.x / length,
    y: vector.y / length,
    z: vector.z / length,
  }
}

export function projectPerspective(point: Vec3, center: Vec2, scale: number, distance: number): Vec2 {
  const perspective = distance / (distance - point.z)

  return {
    x: center.x + point.x * scale * perspective,
    y: center.y + point.y * scale * perspective,
  }
}

export function getGridBounds(polygon: Vec2[], cell: number) {
  const xs = polygon.map((point) => point.x)
  const ys = polygon.map((point) => point.y)

  return {
    left: Math.floor(Math.min(...xs) / cell) - 1,
    right: Math.ceil(Math.max(...xs) / cell) + 1,
    top: Math.floor(Math.min(...ys) / cell) - 1,
    bottom: Math.ceil(Math.max(...ys) / cell) + 1,
  }
}

export function insidePolygon(point: Vec2, polygon: Vec2[]) {
  let inside = false

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    const crosses = a.y > point.y !== b.y > point.y
    const x = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x

    if (crosses && point.x < x) inside = !inside
  }

  return inside
}

export function distanceToPolygonEdge(point: Vec2, polygon: Vec2[]) {
  let distance = Number.POSITIVE_INFINITY

  for (let i = 0; i < polygon.length; i++) {
    const next = (i + 1) % polygon.length
    distance = Math.min(distance, distanceToSegment(point, polygon[i], polygon[next]))
  }

  return distance
}

export function distanceToSegment(point: Vec2, a: Vec2, b: Vec2) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1)
  const x = a.x + dx * t
  const y = a.y + dy * t

  return Math.hypot(point.x - x, point.y - y)
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}
