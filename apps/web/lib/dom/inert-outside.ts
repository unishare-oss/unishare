/**
 * Makes everything on the page except `element` inert, as a modal dialog needs: Tab, clicks and
 * screen readers stay inside it. Each sibling of the element and of every ancestor up to <body>
 * is marked; ones that were inert already are left as they were. Returns the undo.
 */
export function inertOutside(element: HTMLElement): () => void {
  const marked: Element[] = []
  for (let node: HTMLElement = element; node.parentElement && node !== document.body;) {
    const parent: HTMLElement = node.parentElement
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node || sibling.hasAttribute('inert')) continue
      sibling.setAttribute('inert', '')
      marked.push(sibling)
    }
    node = parent
  }
  return () => {
    for (const sibling of marked) sibling.removeAttribute('inert')
  }
}
