import { z } from 'zod'
import type { AgentTool } from './agent-tool.types'

/**
 * The controls Noto can point at (US-44). The web app maps each name to the element on screen;
 * keep the two lists in step (apps/web/lib/assistant/guide-targets.ts).
 */
export const GUIDE_TARGETS = [
  'share_note',
  'search_posts',
  'today',
  'courses',
  'saved',
  'calendar',
  'boards',
  'chat',
  'notifications',
  'profile',
] as const

export type GuideTarget = (typeof GUIDE_TARGETS)[number]

/** Tools that run nothing on the server: they tell the page to do something (US-44). */
export function uiTools(): AgentTool[] {
  return [
    {
      name: 'point_at',
      kind: 'ui',
      surfaces: ['assistant'],
      description:
        "Point at a control on the student's screen so they can find it, such as where to share " +
        'a note or open the calendar. The page highlights it. Then say in one short sentence ' +
        'what it does. Use it when the student asks where something is or how to get somewhere.',
      input: z.object({
        target: z.enum(GUIDE_TARGETS).describe('The control to point at'),
      }),
      label: () => 'Finding it on this page…',
      run: async (_ctx, input: { target: GuideTarget }) => ({ pointed: input.target }),
      point: (input: { target: GuideTarget }) => input.target,
    },
  ]
}
