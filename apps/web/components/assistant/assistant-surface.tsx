'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { A2uiSurfaces, type A2uiAction, type A2uiDataModel } from '@/components/a2ui/a2ui-surfaces'
import { PracticeQuiz } from '@/components/post-detail/practice-quiz'
import type { PracticeQuizAnswer } from '@/lib/practice-quiz/check-answer'
import { localizeDates } from '@/lib/assistant/localize-dates'
import { courseHref, flashcardBack, pickedOption } from '@/lib/assistant/surface-actions'
import type { AssistantSurfaceView } from '@/hooks/use-assistant'

/**
 * One thing Noto drew under a reply, and what its buttons do:
 * - a practice quiz is marked in the browser, as on a post's AI chat;
 * - a flashcard's Show answer writes its back into the card;
 * - a choice sends the picked option as the student's next message (`onPick`, absent when the
 *   choice is no longer the latest question or a reply is on its way);
 * - a course's Open goes to its page (`onNavigate` lets the drawer close on a phone).
 * Dates are written in the student's own time zone (see `localizeDates`).
 */
export function AssistantSurface({
  surface,
  onPick,
  onNavigate,
}: {
  surface: AssistantSurfaceView
  onPick?: (text: string) => void
  onNavigate?: () => void
}) {
  const router = useRouter()
  const messages = useMemo(() => localizeDates(surface.messages), [surface.messages])

  if (surface.kind === 'practice_quiz') {
    const answers = Array.isArray(surface.answers) ? (surface.answers as PracticeQuizAnswer[]) : []
    return (
      <div data-surface="practice_quiz">
        <PracticeQuiz quiz={{ messages: surface.messages, answers }} />
      </div>
    )
  }

  function handleAction(action: A2uiAction, dataModel: A2uiDataModel) {
    const index = action.context.index
    if (surface.kind === 'flashcards' && action.name === 'reveal') {
      const back = flashcardBack(surface.answers, index)
      if (back) dataModel.set(`/c/${Number(index)}/back`, back)
    } else if (surface.kind === 'choice' && action.name === 'pick') {
      const option = pickedOption(surface.answers, index)
      if (option && onPick) onPick(option)
    } else if (surface.kind === 'courses' && action.name === 'open') {
      const href = courseHref(action.context.courseId)
      if (href) {
        router.push(href)
        onNavigate?.()
      }
    }
  }

  // A choice that can't be answered any more (an older reply, a reply on its way, no messages
  // left today) stays on screen but its buttons are off, not buttons that do nothing. A disabled
  // fieldset turns off every control inside it, and reads that way to a screen reader too.
  const answerable = surface.kind !== 'choice' || Boolean(onPick)
  return (
    <fieldset
      data-surface={surface.kind}
      disabled={!answerable}
      className="m-0 min-w-0 border-0 p-0 disabled:opacity-60"
    >
      <A2uiSurfaces messages={messages} onAction={handleAction} />
    </fieldset>
  )
}
