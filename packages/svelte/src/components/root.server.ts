// SSR can run with browser globals present in the host process.
function renderRoot(avatar: { renderToString(): string }) {
  return avatar.renderToString()
}

export { renderRoot }
