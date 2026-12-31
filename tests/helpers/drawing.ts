/** Place on paper as x and y, with y pointing up. */
type Place = readonly [number, number]

/** A circle, or a part of one, clockwise from the top. */
function ring(x: number, y: number, radius: number, share = 1): Place[] {
  return Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * share * Math.PI * 2

    return [x + Math.sin(angle) * radius, y + Math.cos(angle) * radius]
  })
}

/** A line from place to place, as a steady hand draws it. */
function line(...stops: Place[]): Place[] {
  return stops.flatMap(([x, y], i) => {
    const [u, v] = stops[i + 1] ?? [x, y]

    return Array.from({ length: 10 }, (_, k): Place => [x + ((u - x) * k) / 10, y + ((v - y) * k) / 10])
  })
}

export { line, ring }
