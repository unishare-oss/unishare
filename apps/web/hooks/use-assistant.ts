'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { PageContext } from '@/lib/assistant/page-context'
import { ApiError } from '@/src/lib/api/fetcher'
import {
  streamAssistantMessage,
  type EditableField,
  type SurfaceKind,
} from '@/src/lib/api/assistant-stream'
import {
  assistantControllerCancelAction,
  assistantControllerConfirmAction,
  assistantControllerCreateConversation,
  assistantControllerGetMessages,
  assistantControllerListActions,
  assistantControllerListSurfaces,
  assistantControllerRemove,
  assistantControllerRename,
  getAssistantControllerListConversationsQueryKey,
  getAssistantControllerStatusQueryKey,
  useAssistantControllerListConversations,
  useAssistantControllerStatus,
} from '@/src/lib/api/generated/assistant/assistant'

/** Kept so the drawer reopens on the same conversation after a reload. */
const STORAGE_KEY = 'assistant:conversation'

export interface AssistantTurn {
  /** Stable within the drawer, so a streamed reply finds its own bubble. */
  key: string
  role: 'user' | 'assistant'
  content: string
  /** What Noto did on the way to this answer, such as "Reading this note…". */
  steps: string[]
  sources: { id: string; title: string }[]
  /** Controls this reply pointed at (US-44), so the drawer can point at them again. */
  points: string[]
}

export interface PendingAction {
  id: string
  summary: string
  /** What the confirm button says: "Post comment". */
  confirmLabel: string
  /** An icon for the button by name ("reaction:LOVE"); the page picks the picture. */
  confirmIcon?: string
  /** Words the student may change on the card before confirming. */
  editable: EditableField[]
  /** The reply that proposed it, so its card shows under that reply. */
  turnKey?: string
}

/** Something Noto drew under a reply: a quiz, flashcards, choices, a list. */
export interface AssistantSurfaceView {
  id: string
  kind: SurfaceKind
  messages: Record<string, unknown>[]
  /** What the student checks or reveals, kept outside the surface. */
  answers?: unknown
  /** The reply it belongs to. */
  turnKey?: string
}

/** The functions that write something slow to draw, and what they draw. */
const SURFACE_BY_TOOL: Record<string, SurfaceKind> = {
  practice_quiz: 'practice_quiz',
  show_flashcards: 'flashcards',
}

/** The button of a card saved before each card said what its button does. */
const DEFAULT_CONFIRM_LABEL = 'Do it'

/** What happened to an action after the student answered it, under the reply that proposed it. */
export interface ActionNote {
  id: string
  text: string
  turnKey?: string
  /** Confirmed, but whether it went through is not known yet: the drawer offers a check. */
  unknown?: true
}

/** A note's flag for an outcome Unishare can't tell yet. */
const unknownIf = (yes: boolean) => (yes ? { unknown: true as const } : {})

/** The words for an answered action, the same live and after a reload. */
function outcomeText(status: string, error?: string) {
  if (status === 'CONFIRMED') return 'Done.'
  if (status === 'CANCELLED') return 'Cancelled.'
  if (status === 'RUNNING') return 'Not sure this went through yet. Check before trying again.'
  return error ?? 'That didn’t work. Nothing changed.'
}

/**
 * The reply that proposed each saved action: the first reply saved after it, since a reply is
 * saved when it ends and its actions while it runs.
 */
function replyFor(createdAt: string, replies: { key: string; createdAt: string }[]) {
  return replies.find((r) => r.createdAt >= createdAt)?.key
}

// Storage can throw (blocked site data, some private windows). Noto then just forgets the
// conversation between visits.
function readStored() {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do: see readStored.
  }
}

/**
 * Everything the Noto drawer needs: the saved conversations, the open one, a streamed reply, and
 * actions that wait for the student's OK before they run.
 */
export function useAssistant({ active }: { active: boolean }) {
  const queryClient = useQueryClient()
  // The drawer is on every page, so nothing is fetched until the student first opens it.
  const status = useAssistantControllerStatus({
    query: { enabled: active, select: (res) => res.data },
  })
  const list = useAssistantControllerListConversations({
    query: { enabled: active, select: (res) => res.data },
  })

  // Reopens the conversation the student had open last time. The drawer only mounts in the
  // browser, after the page has loaded, so reading storage here cannot cause a hydration mismatch.
  const [conversationId, setConversationId] = useState<string | null>(readStored)
  const [messages, setMessages] = useState<AssistantTurn[]>([])
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([])
  const [surfaces, setSurfaces] = useState<AssistantSurfaceView[]>([])
  /**
   * The surface Noto is writing right now, from the moment its function starts until it is drawn,
   * so the drawer can show a place for it instead of nothing. Null otherwise.
   */
  const [building, setBuilding] = useState<SurfaceKind | null>(null)
  const [actionNotes, setActionNotes] = useState<ActionNote[]>([])
  const [isPending, setIsPending] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** A chat that failed to load for a moment, so the drawer can offer to try again. */
  const [failedLoad, setFailedLoad] = useState<string | null>(null)
  /** The control Noto last pointed at (US-44), until the next question. */
  const [pointTarget, setPointTarget] = useState<string | null>(null)
  /** A saved chat's history is on its way: nothing can be sent until it is shown. */
  const [isLoading, setIsLoading] = useState(false)
  /**
   * Cards the student answered whose answer hasn't come back, with the reply each belongs to in
   * the chat as last loaded. A chat list read before the answer still says PENDING, and must not
   * bring the card back.
   */
  const answering = useRef(new Map<string, string | undefined>())
  const abortRef = useRef<AbortController | null>(null)
  const turnCount = useRef(0)
  /**
   * Goes up whenever the student picks another chat, starts a new one or sends. A request that
   * finishes after that belongs to a chat no longer on screen, so it leaves the state alone.
   */
  const selection = useRef(0)
  const nextSelection = () => ++selection.current
  /** The open chat, read by work that finishes later (a delete). */
  const openId = useRef<string | null>(conversationId)

  /** Shows `id` (or a new chat for null) with nothing in it yet: no messages, cards or notes. */
  const resetChat = useCallback((id: string | null) => {
    openId.current = id
    setConversationId(id)
    remember(id)
    setMessages([])
    setPendingActions([])
    setSurfaces([])
    setBuilding(null)
    setActionNotes([])
    setError(null)
    setFailedLoad(null)
    // The highlight belongs to the chat that made it; each reply keeps its own Open button.
    setPointTarget(null)
    setIsLoading(false)
  }, [])

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getAssistantControllerStatusQueryKey() })
    void queryClient.invalidateQueries({
      queryKey: getAssistantControllerListConversationsQueryKey(),
    })
  }, [queryClient])

  /**
   * Fetches a conversation's messages and waiting actions. Sets state only once they arrive, and
   * only while `token` is still the current selection.
   */
  const load = useCallback(
    async (id: string, token: number) => {
      setIsLoading(true)
      try {
        const [history, actions, drawn] = await Promise.all([
          assistantControllerGetMessages(id),
          assistantControllerListActions(id),
          assistantControllerListSurfaces(id),
        ])
        if (selection.current !== token) return
        const replies = history.data
          .filter((m) => m.role === 'MODEL')
          .map((m) => ({ key: m.id, createdAt: String(m.createdAt) }))
        setMessages(
          history.data.map((m) => ({
            key: m.id,
            role: m.role === 'USER' ? 'user' : 'assistant',
            content: m.content,
            steps: [],
            sources: [],
            points: m.pointedAt ?? [],
          })),
        )
        const saved = actions.data.map((a) => ({
          ...a,
          turnKey: replyFor(String(a.createdAt), replies),
        }))
        for (const a of saved) {
          if (answering.current.has(a.id)) answering.current.set(a.id, a.turnKey)
        }
        setPendingActions(
          saved
            .filter((a) => a.status === 'PENDING' && !answering.current.has(a.id))
            .map((a) => ({
              id: a.id,
              summary: a.summary,
              confirmLabel: a.confirmLabel || DEFAULT_CONFIRM_LABEL,
              ...(a.confirmIcon && { confirmIcon: a.confirmIcon }),
              editable: a.editable ?? [],
              turnKey: a.turnKey,
            })),
        )
        setSurfaces(
          drawn.data.map((s) => ({
            id: s.id,
            kind: s.kind,
            messages: s.messages,
            answers: s.answers ?? undefined,
            turnKey: replyFor(String(s.createdAt), replies),
          })),
        )
        setActionNotes(
          saved
            .filter((a) => a.status !== 'PENDING')
            .map((a) => ({
              id: a.id,
              text: outcomeText(a.status, (a.result as { error?: string } | null)?.error),
              turnKey: a.turnKey,
              ...unknownIf(a.status === 'RUNNING'),
            })),
        )
      } catch (err) {
        if (selection.current !== token) return
        if (err instanceof ApiError && err.status === 404) {
          // Deleted elsewhere: start fresh instead of showing a broken one.
          resetChat(null)
        } else {
          setError('Couldn’t load this chat.')
          setFailedLoad(id)
        }
      } finally {
        if (selection.current === token) setIsLoading(false)
      }
    },
    [resetChat],
  )

  const openConversation = useCallback(
    async (id: string) => {
      abortRef.current?.abort()
      const token = nextSelection()
      // The old chat goes at once, so it never shows under the new one while that loads.
      resetChat(id)
      await load(id, token)
    },
    [load, resetChat],
  )

  // Load the reopened conversation once, the first time the drawer opens.
  const restored = useRef(conversationId)
  useEffect(() => {
    if (!active || !restored.current) return
    const id = restored.current
    restored.current = null
    void load(id, selection.current)
  }, [active, load])

  useEffect(() => () => abortRef.current?.abort(), [])

  const newChat = useCallback(() => {
    abortRef.current?.abort()
    nextSelection()
    resetChat(null)
    setPointTarget(null)
  }, [resetChat])

  const send = useCallback(
    async (text: string, context: PageContext | null) => {
      setError(null)
      setFailedLoad(null)
      setUnavailable(false)
      setPointTarget(null)
      setIsPending(true)
      const token = nextSelection()
      const turn = ++turnCount.current
      setMessages((prev) => [
        ...prev,
        { key: `q${turn}`, role: 'user', content: text, steps: [], sources: [], points: [] },
      ])

      const controller = new AbortController()
      abortRef.current = controller
      // The reply bubble only appears once there is something to put in it. The updater must stay
      // pure (StrictMode runs it twice), so it finds the reply by key instead of a flag.
      const replyKey = `a${turn}`
      const updateReply = (change: (turn: AssistantTurn) => AssistantTurn) => {
        setMessages((prev) => {
          const at = prev.findIndex((t) => t.key === replyKey)
          if (at === -1) {
            const empty: AssistantTurn = {
              key: replyKey,
              role: 'assistant',
              content: '',
              steps: [],
              sources: [],
              points: [],
            }
            return [...prev, change(empty)]
          }
          return prev.map((t, i) => (i === at ? change(t) : t))
        })
      }

      try {
        let id = conversationId
        if (!id) {
          const created = await assistantControllerCreateConversation()
          // The student picked another chat while this one was being made: leave theirs open.
          if (controller.signal.aborted || selection.current !== token) return
          id = created.data.id
          setConversationId(id)
          openId.current = id
          remember(id)
        }

        for await (const event of streamAssistantMessage(id, text, context, controller.signal)) {
          // Whatever comes next ends the wait for the surface: it drew, it failed, or Noto went on.
          if (event.type !== 'tool_call') setBuilding(null)
          if (event.type === 'text') {
            updateReply((turn) => ({ ...turn, content: turn.content + event.delta }))
          } else if (event.type === 'tool_call') {
            setBuilding(SURFACE_BY_TOOL[event.name] ?? null)
            updateReply((turn) => ({ ...turn, steps: [...turn.steps, event.label] }))
          } else if (event.type === 'sources') {
            updateReply((turn) => ({
              ...turn,
              sources: [
                ...turn.sources,
                ...event.posts.filter((p) => !turn.sources.some((s) => s.id === p.id)),
              ],
            }))
          } else if (event.type === 'point') {
            setPointTarget(event.target)
            updateReply((turn) =>
              turn.points.includes(event.target)
                ? turn
                : { ...turn, points: [...turn.points, event.target] },
            )
          } else if (event.type === 'action') {
            setPendingActions((prev) => [
              ...prev,
              {
                id: event.id,
                summary: event.summary,
                confirmLabel: event.confirmLabel || DEFAULT_CONFIRM_LABEL,
                ...(event.confirmIcon && { confirmIcon: event.confirmIcon }),
                editable: event.editable ?? [],
                turnKey: replyKey,
              },
            ])
          } else if (event.type === 'surface') {
            setSurfaces((prev) =>
              prev.some((s) => s.id === event.id)
                ? prev
                : [
                    ...prev,
                    {
                      id: event.id,
                      kind: event.kind,
                      messages: event.messages,
                      answers: event.answers,
                      turnKey: replyKey,
                    },
                  ],
            )
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof ApiError && err.status === 503) setUnavailable(true)
        else setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        // Only the stream that still owns the hook may clear it: an older one ending must not
        // wipe the placeholder of a newer reply that has started since.
        if (abortRef.current === controller) {
          setIsPending(false)
          setBuilding(null)
        }
        refresh()
      }
    },
    [conversationId, refresh],
  )

  const decide = useCallback(
    async (id: string, choice: 'confirm' | 'cancel', edits?: Record<string, string>) => {
      const owner = conversationId
      const card = pendingActions.find((a) => a.id === id)
      answering.current.set(id, card?.turnKey)
      setPendingActions((prev) => prev.filter((a) => a.id !== id))

      // Shown only in the card's own chat, if that chat is open when the answer comes back (also
      // after leaving and reopening it). One line per card: a second answer replaces the first.
      // `cardBack` puts the card back when the answer never reached the server.
      const show = (
        text: string,
        {
          unknown = false,
          cardBack = null,
        }: { unknown?: boolean; cardBack?: Omit<PendingAction, 'turnKey'> | null } = {},
      ) => {
        const turnKey = answering.current.get(id)
        answering.current.delete(id)
        if (openId.current !== owner) return
        setActionNotes((prev) => [
          ...prev.filter((n) => n.id !== id),
          { id, text, turnKey, ...unknownIf(unknown) },
        ])
        setPendingActions((prev) => {
          const rest = prev.filter((a) => a.id !== id)
          return cardBack ? [...rest, { ...cardBack, turnKey }] : rest
        })
      }

      try {
        const res =
          choice === 'confirm'
            ? await assistantControllerConfirmAction(id, edits ? { edits } : {})
            : await assistantControllerCancelAction(id)
        const outcome = res.data as { status: string; error?: string }
        show(outcomeText(outcome.status, outcome.error), { unknown: outcome.status === 'RUNNING' })
      } catch (err) {
        // The answer may be lost although the server acted, so ask what happened instead of
        // trying again, and put the card back if it is still waiting.
        const fallback =
          err instanceof ApiError ? err.message : 'Couldn’t reach Unishare. Try again.'
        const lookup = owner
          ? await assistantControllerListActions(owner).then(
              (res) => ({ ok: true as const, saved: res.data.find((a) => a.id === id) }),
              () => ({ ok: false as const }),
            )
          : { ok: false as const }
        // Still waiting, or the server couldn't be asked either: the card comes back, so the
        // student can try again. A second click is safe, since the server runs it only once.
        if (!lookup.ok || lookup.saved?.status === 'PENDING') {
          show(
            lookup.ok
              ? fallback
              : 'Couldn’t reach Unishare, so this may not have gone through. Try again.',
            {
              cardBack:
                lookup.ok && lookup.saved
                  ? {
                      id,
                      summary: lookup.saved.summary,
                      confirmLabel: lookup.saved.confirmLabel || DEFAULT_CONFIRM_LABEL,
                      ...(lookup.saved.confirmIcon && { confirmIcon: lookup.saved.confirmIcon }),
                      editable: lookup.saved.editable ?? [],
                    }
                  : card
                    ? {
                        id,
                        summary: card.summary,
                        confirmLabel: card.confirmLabel,
                        confirmIcon: card.confirmIcon,
                        editable: card.editable,
                      }
                    : null,
            },
          )
          return
        }
        const saved = lookup.saved
        show(
          saved
            ? // The stored reason, as a reload of the chat would show it.
              outcomeText(saved.status, (saved.result as { error?: string } | null)?.error)
            : outcomeText('FAILED', fallback),
          { unknown: saved?.status === 'RUNNING' },
        )
      }
    },
    [conversationId, pendingActions],
  )

  /**
   * Asks the server what became of an action whose outcome was unknown. Only reads its status:
   * answering the card again could run a write that already happened.
   */
  const recheck = useCallback(
    async (id: string) => {
      const owner = conversationId
      if (!owner) return
      // Only into its own chat, if that chat is still open when the answer comes back.
      const note = (text: string, unknown: boolean) => {
        if (openId.current !== owner) return
        setActionNotes((prev) =>
          prev.map((n) =>
            n.id === id ? { id, text, turnKey: n.turnKey, ...unknownIf(unknown) } : n,
          ),
        )
      }
      try {
        const res = await assistantControllerListActions(owner)
        const saved = res.data.find((a) => a.id === id)
        if (!saved) return
        if (saved.status === 'RUNNING') {
          note('Still not sure this went through. Check again in a minute.', true)
        } else {
          note(outcomeText(saved.status, (saved.result as { error?: string } | null)?.error), false)
        }
      } catch {
        note('Couldn’t reach Unishare. Check again in a minute.', true)
      }
    },
    [conversationId],
  )

  const removeConversation = useCallback(
    async (id: string) => {
      try {
        await assistantControllerRemove(id)
      } catch {
        setError('Couldn’t delete that chat. Try again.')
        return
      }
      // The chat open now, not when the delete started: the student may have moved on.
      if (id === openId.current) newChat()
      refresh()
    },
    [newChat, refresh],
  )

  const renameConversation = useCallback(
    async (id: string, title: string) => {
      const trimmed = title.trim()
      if (!trimmed) return
      try {
        await assistantControllerRename(id, { title: trimmed })
        refresh()
      } catch {
        setError('Couldn’t rename that chat. Try a shorter name.')
      }
    },
    [refresh],
  )

  return {
    enabled: status.data?.enabled,
    remainingToday: status.data?.remainingToday,
    conversations: list.data ?? [],
    conversationId,
    messages,
    pendingActions,
    surfaces,
    building,
    actionNotes,
    isPending,
    isLoading,
    unavailable,
    error,
    retry: failedLoad ? () => openConversation(failedLoad) : null,
    pointTarget,
    clearPoint: () => setPointTarget(null),
    pointAt: (target: string) => setPointTarget(target),
    send,
    openConversation,
    newChat,
    confirm: (id: string, edits?: Record<string, string>) => decide(id, 'confirm', edits),
    cancel: (id: string) => decide(id, 'cancel'),
    recheck,
    removeConversation,
    renameConversation,
  }
}
