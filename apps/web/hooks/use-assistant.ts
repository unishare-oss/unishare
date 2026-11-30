'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { PageContext } from '@/lib/assistant/page-context'
import { ApiError } from '@/src/lib/api/fetcher'
import { streamAssistantMessage } from '@/src/lib/api/assistant-stream'
import {
  assistantControllerCancelAction,
  assistantControllerConfirmAction,
  assistantControllerCreateConversation,
  assistantControllerGetMessages,
  assistantControllerListActions,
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
}

export interface PendingAction {
  id: string
  summary: string
}

/** What happened to an action after the student answered it. */
export interface ActionNote {
  id: string
  text: string
}

interface ConversationSummary {
  id: string
  title: string
  updatedAt: string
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
  const status = useAssistantControllerStatus({ query: { enabled: active } })
  const list = useAssistantControllerListConversations({ query: { enabled: active } })

  // Reopens the conversation the student had open last time. The drawer only mounts in the
  // browser, after the page has loaded, so reading storage here cannot cause a hydration mismatch.
  const [conversationId, setConversationId] = useState<string | null>(readStored)
  const [messages, setMessages] = useState<AssistantTurn[]>([])
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([])
  const [actionNotes, setActionNotes] = useState<ActionNote[]>([])
  const [isPending, setIsPending] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The control Noto last pointed at (US-44), until the next question. */
  const [pointTarget, setPointTarget] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const turnCount = useRef(0)

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getAssistantControllerStatusQueryKey() })
    void queryClient.invalidateQueries({
      queryKey: getAssistantControllerListConversationsQueryKey(),
    })
  }, [queryClient])

  /** Fetches a conversation's messages and waiting actions. Sets state only once they arrive. */
  const load = useCallback(async (id: string) => {
    try {
      const [history, actions] = await Promise.all([
        assistantControllerGetMessages(id),
        assistantControllerListActions(id),
      ])
      setMessages(
        history.data.map((m) => ({
          key: m.id,
          role: m.role === 'USER' ? 'user' : 'assistant',
          content: m.content,
          steps: [],
          sources: [],
        })),
      )
      setPendingActions(
        actions.data
          .filter((a) => a.status === 'PENDING')
          .map((a) => ({ id: a.id, summary: a.summary })),
      )
    } catch {
      // A conversation deleted elsewhere: start fresh instead of showing a broken one.
      setConversationId(null)
      remember(null)
      setMessages([])
      setPendingActions([])
    }
  }, [])

  const openConversation = useCallback(
    async (id: string) => {
      abortRef.current?.abort()
      setConversationId(id)
      remember(id)
      setError(null)
      setActionNotes([])
      await load(id)
    },
    [load],
  )

  // Load the reopened conversation once, on mount.
  // Load the reopened conversation once, the first time the drawer opens.
  const restored = useRef(conversationId)
  useEffect(() => {
    if (!active || !restored.current) return
    const id = restored.current
    restored.current = null
    void load(id)
  }, [active, load])

  useEffect(() => () => abortRef.current?.abort(), [])

  const newChat = useCallback(() => {
    abortRef.current?.abort()
    setConversationId(null)
    remember(null)
    setMessages([])
    setPendingActions([])
    setActionNotes([])
    setError(null)
    setPointTarget(null)
  }, [])

  const send = useCallback(
    async (text: string, context: PageContext | null) => {
      setError(null)
      setUnavailable(false)
      setPointTarget(null)
      setIsPending(true)
      const turn = ++turnCount.current
      setMessages((prev) => [
        ...prev,
        { key: `q${turn}`, role: 'user', content: text, steps: [], sources: [] },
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
          id = created.data.id
          setConversationId(id)
          remember(id)
        }

        for await (const event of streamAssistantMessage(id, text, context, controller.signal)) {
          if (event.type === 'text') {
            updateReply((turn) => ({ ...turn, content: turn.content + event.delta }))
          } else if (event.type === 'tool_call') {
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
          } else if (event.type === 'action') {
            setPendingActions((prev) => [...prev, { id: event.id, summary: event.summary }])
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return
        if (err instanceof ApiError && err.status === 503) setUnavailable(true)
        else setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        if (abortRef.current === controller) setIsPending(false)
        refresh()
      }
    },
    [conversationId, refresh],
  )

  const decide = useCallback(async (id: string, choice: 'confirm' | 'cancel') => {
    setPendingActions((prev) => prev.filter((a) => a.id !== id))
    let text: string
    try {
      const res =
        choice === 'confirm'
          ? await assistantControllerConfirmAction(id)
          : await assistantControllerCancelAction(id)
      const outcome = res.data as { status: string; error?: string }
      text =
        outcome.status === 'CONFIRMED'
          ? 'Done.'
          : outcome.status === 'CANCELLED'
            ? 'Cancelled.'
            : (outcome.error ?? 'That didn’t work. Nothing changed.')
    } catch (err) {
      text = err instanceof Error ? err.message : 'That didn’t work. Nothing changed.'
    }
    setActionNotes((prev) => [...prev, { id, text }])
  }, [])

  const removeConversation = useCallback(
    async (id: string) => {
      await assistantControllerRemove(id)
      if (id === conversationId) newChat()
      refresh()
    },
    [conversationId, newChat, refresh],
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

  const statusData = status.data?.data as { enabled: boolean; remainingToday: number } | undefined

  return {
    enabled: statusData?.enabled,
    remainingToday: statusData?.remainingToday,
    conversations: (list.data?.data ?? []) as unknown as ConversationSummary[],
    conversationId,
    messages,
    pendingActions,
    actionNotes,
    isPending,
    unavailable,
    error,
    pointTarget,
    clearPoint: () => setPointTarget(null),
    send,
    openConversation,
    newChat,
    confirm: (id: string) => decide(id, 'confirm'),
    cancel: (id: string) => decide(id, 'cancel'),
    removeConversation,
    renameConversation,
  }
}
