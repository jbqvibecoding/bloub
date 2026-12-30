/** Create an element with a class and some children. */
function create<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag)
  element.className = className
  element.append(...children)

  return element
}

/** Give an element other children. `replaceChildren` came only with Chrome 86. */
function refill(element: Element, ...children: Node[]) {
  element.textContent = ''
  element.append(...children)
}

/** Add a style sheet to a shadow root. */
function addStyles(root: ShadowRoot, css: string) {
  try {
    // A strict content security policy forbids style elements, but not this.
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    root.adoptedStyleSheets = [sheet]
  } catch {
    // Safari learned it with version 16.4.
    const style = create('style', '')
    style.textContent = css
    root.append(style)
  }
}

export { addStyles, create, refill }
