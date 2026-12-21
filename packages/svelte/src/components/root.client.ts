// Hydration reuses the server SVG. A new client mount only needs an empty root.
function renderRoot(_avatar: { renderToString(): string }) {
  return '<svg></svg>'
}

export { renderRoot }
