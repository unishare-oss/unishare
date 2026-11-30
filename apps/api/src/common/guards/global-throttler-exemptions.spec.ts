import { DecksController } from '@/modules/decks/decks.controller'
import { McpController } from '@/modules/mcp/mcp.controller'
import { GLOBAL_THROTTLER } from './global-throttler.guard'

const skipsGlobal = (handler: object) =>
  Reflect.getMetadata(`THROTTLER:SKIP${GLOBAL_THROTTLER}`, handler) === true

/** The only routes outside the global limit, each because something else limits it. */
describe('routes exempt from the global rate limit', () => {
  it('exempts /mcp, which is limited per account once its token is verified', () => {
    expect(skipsGlobal(McpController.prototype.handle)).toBe(true)
  })

  it('exempts frame-auth, which Traefik calls for every asset the editor loads', () => {
    expect(skipsGlobal(DecksController.prototype.frameAuthorize)).toBe(true)
  })

  it('keeps the MCP metadata route counted', () => {
    expect(skipsGlobal(McpController.prototype.protectedResource)).toBe(false)
  })
})
