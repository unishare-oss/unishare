import { afterEach, describe, expect, it } from 'vitest'
import { inertOutside } from './inert-outside'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('inertOutside', () => {
  it('makes everything but the element inert, at every level, and undoes only what it did', () => {
    document.body.innerHTML = `
      <header id="header"></header>
      <main id="main">
        <nav id="nav"></nav>
        <section id="wrap"><aside id="panel"><button id="inside">x</button></aside><p id="beside"></p></section>
      </main>
      <div id="toast" inert></div>`
    const byId = (id: string) => document.getElementById(id)!
    // The attribute, which jsdom keeps (it has no `inert` property).
    const inert = (id: string) => byId(id).hasAttribute('inert')

    const undo = inertOutside(byId('panel'))

    for (const id of ['header', 'nav', 'beside', 'toast']) expect(inert(id)).toBe(true)
    for (const id of ['main', 'wrap', 'panel', 'inside']) expect(inert(id)).toBe(false)

    undo()

    for (const id of ['header', 'nav', 'beside']) expect(inert(id)).toBe(false)
    // It was inert before, so it stays that way.
    expect(inert('toast')).toBe(true)
  })
})
