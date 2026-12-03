'use client'

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { formatDistanceToNow } from 'date-fns'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  AlertTriangle,
  ArrowUpRight,
  FileText,
  History,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { Noto } from '@/components/noto/noto'
import { Button, buttonVariants } from '@/components/ui/button'
import { AiSuggestedPrompts } from '@/components/ai/ai-suggested-prompts'
import { ASSISTANT_LIMITS } from '@unishare/config'
import { AiComposer } from '@/components/ai/ai-composer'
import { AiMessage, AiThinking } from '@/components/ai/ai-message'
import { Notice } from '@/components/shared/notice'
import { ActionCard } from '@/components/assistant/assistant-action-card'
import { AssistantSurface } from '@/components/assistant/assistant-surface'
import { SurfacePlaceholder } from '@/components/assistant/surface-placeholder'
import { useAssistant, type AssistantTurn } from '@/hooks/use-assistant'
import { useMediaQuery } from '@/hooks/use-media-query'
import { inertOutside } from '@/lib/dom/inert-outside'
import { pageContextFor } from '@/lib/assistant/page-context'
import { findGuideElement, guideControl } from '@/lib/assistant/guide-targets'
import { cn } from '@/lib/utils'

type Assistant = ReturnType<typeof useAssistant>

function starterQuestions(onPost: boolean) {
  return [
    onPost ? 'Explain this note simply' : 'Find notes for my next exam',
    'What exams do I have soon?',
    'Show my saved posts',
  ]
}

/** What Noto did on the way and the notes it read, under its answer. */
/** Steps in a row that are the same (Noto searching four times) read as one line with a count. */
function collapseSteps(steps: string[]) {
  const out: { step: string; times: number }[] = []
  for (const step of steps) {
    const last = out[out.length - 1]
    if (last?.step === step) last.times += 1
    else out.push({ step, times: 1 })
  }
  return out
}

function TurnFooter({
  turn,
  streaming,
  onPoint,
  onUnpoint,
  onOpenControl,
}: {
  turn: AssistantTurn
  streaming: boolean
  onPoint: (target: string) => void
  onUnpoint: () => void
  onOpenControl: (target: string) => void
}) {
  // What Noto pointed at stays on its reply: hovering rings the control again and clicking
  // opens it. Shown once the reply is written, so it reads after the words that name it.
  const points = streaming
    ? []
    : turn.points.flatMap((target) => {
        const control = guideControl(target)
        return control ? [control] : []
      })
  // Status lines are progress, like the post AI chat's thinking dots: once the answer is
  // written they go, so the reply ends with its words, its actions and its sources.
  const steps = streaming ? collapseSteps(turn.steps) : []
  if (steps.length === 0 && turn.sources.length === 0 && points.length === 0) return null
  return (
    <div className="grid min-w-0 gap-0.5 text-[13px] text-muted-foreground">
      {steps.map(({ step, times }, i) => (
        <p key={i}>{times > 1 ? `${step} ×${times}` : step}</p>
      ))}
      {points.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {points.map(({ target, label, href }) => {
            // An action, so it looks like a button. Hover and focus ring the control on the page.
            const props = {
              'data-variant': 'neutral',
              className: cn(
                buttonVariants({ variant: 'neutral', size: 'sm' }),
                'gap-1.5 text-ink max-md:h-11',
              ),
              onMouseEnter: () => onPoint(target),
              onMouseLeave: onUnpoint,
              onFocus: () => onPoint(target),
              onBlur: onUnpoint,
              onClick: () => onOpenControl(target),
            }
            const content = (
              <>
                Open {label}
                <ArrowUpRight aria-hidden className="size-4" />
              </>
            )
            return href ? (
              <Link key={target} href={href} {...props}>
                {content}
              </Link>
            ) : (
              <button key={target} type="button" {...props}>
                {content}
              </button>
            )
          })}
        </div>
      )}
      {turn.sources.length > 0 && <SourcesConsulted sources={turn.sources} />}
    </div>
  )
}

/** One chip, then "+N more": the sources stay out of the way of the answer. */
const SOURCES_SHOWN = 1

/**
 * The posts Noto's lookups returned for this reply, set apart from the answer under a line, as the
 * post AI chat does with its citations. "Consulted", not "from": the answer may not use them all.
 */
function SourcesConsulted({ sources }: { sources: { id: string; title: string }[] }) {
  const [all, setAll] = useState(false)
  const labelId = useId()
  const shown = all ? sources : sources.slice(0, SOURCES_SHOWN)
  const chip =
    'inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-xs transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-sky/40 focus-visible:outline-none max-md:min-h-11'
  return (
    <div data-sources className="mt-2 grid min-w-0 gap-1.5 border-t border-line pt-2">
      <p id={labelId} className="text-xs text-muted-foreground">
        Sources consulted
      </p>
      <ul aria-labelledby={labelId} className="flex min-w-0 flex-wrap gap-1.5">
        {shown.map((source) => (
          <li key={source.id} className="min-w-0 max-w-full">
            <Link href={`/posts/${source.id}`} className={cn(chip, 'text-ink')}>
              <FileText aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{source.title}</span>
            </Link>
          </li>
        ))}
        {!all && sources.length > SOURCES_SHOWN && (
          <li>
            <button
              type="button"
              className={cn(chip, 'text-muted-foreground hover:text-ink')}
              onClick={() => setAll(true)}
            >
              +{sources.length - SOURCES_SHOWN} more
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}

function PastChats({ assistant, onPicked }: { assistant: Assistant; onPicked: () => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [name, setName] = useState('')

  if (assistant.conversations.length === 0) {
    return <p className="text-[15px] text-muted-foreground">No past chats yet.</p>
  }
  const icon = 'text-ink/80 hover:bg-surface-2 hover:text-ink'
  return (
    <ul className="grid divide-y divide-line">
      {assistant.conversations.map((c) => {
        const current = c.id === assistant.conversationId
        // Deleting can't be undone, so the row asks first, in place.
        if (deleting === c.id) {
          return (
            <li key={c.id} className="grid gap-2 py-2.5">
              <p className="px-2 text-[15px] text-ink">
                Delete “<span className="font-semibold">{c.title}</span>”? This can’t be undone.
              </p>
              <div className="flex gap-2 px-2">
                <Button
                  size="sm"
                  className="max-md:h-11"
                  variant="destructive"
                  autoFocus
                  onClick={() => {
                    setDeleting(null)
                    void assistant.removeConversation(c.id)
                  }}
                >
                  Delete chat
                </Button>
                <Button
                  size="sm"
                  className="max-md:h-11"
                  variant="neutral"
                  onClick={() => setDeleting(null)}
                >
                  Keep
                </Button>
              </div>
            </li>
          )
        }
        return (
          <li key={c.id} className="flex items-center gap-1">
            {editing === c.id ? (
              <input
                autoFocus
                aria-label="Chat name"
                value={name}
                maxLength={ASSISTANT_LIMITS.titleMax}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setEditing(null)}
                onKeyDown={(e) => {
                  // The Enter that finishes a character in an IME (Thai, Japanese) is not a rename.
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void assistant.renameConversation(c.id, name)
                    setEditing(null)
                  } else if (e.key === 'Escape') {
                    // Escape closes the drawer everywhere else; here it only stops renaming.
                    e.stopPropagation()
                    setEditing(null)
                  }
                }}
                className="my-1 min-w-0 flex-1 rounded-lg border border-line bg-background px-2 py-2 text-base text-ink outline-none focus:border-muted-foreground md:text-[15px]"
              />
            ) : (
              <button
                type="button"
                aria-label={c.title}
                aria-current={current || undefined}
                onClick={() => {
                  void assistant.openConversation(c.id)
                  onPicked()
                }}
                className={cn(
                  'grid min-w-0 flex-1 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none',
                  current && 'bg-surface-2',
                )}
              >
                <span className={cn('truncate text-[15px] text-ink', current && 'font-semibold')}>
                  {c.title}
                </span>
                <span className="text-[13px] text-muted-foreground">
                  {current ? 'Open now · ' : ''}
                  {formatDistanceToNow(new Date(c.updatedAt), { addSuffix: true })}
                </span>
              </button>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Rename ${c.title}`}
              className={cn(icon, 'max-md:size-11')}
              onClick={() => {
                setName(c.title)
                setEditing(c.id)
              }}
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Delete ${c.title}`}
              className={cn(icon, 'max-md:size-11')}
              onClick={() => setDeleting(c.id)}
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

function Conversation({
  assistant,
  onAsk,
  onPost,
  onOpenControl,
  onLeave,
}: {
  assistant: Assistant
  onAsk: (text: string) => void
  onPost: boolean
  onOpenControl: (target: string) => void
  /** The student opened a page from a surface: on a phone the drawer gets out of the way. */
  onLeave: () => void
}) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const { messages, isPending } = assistant

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'nearest' })
  }, [
    messages,
    assistant.pendingActions,
    assistant.actionNotes,
    assistant.surfaces,
    assistant.building,
  ])

  // Each card and each answered action stays under the reply that proposed it. One whose reply
  // isn't on screen yet (it arrived before any text) goes at the end until the reply shows.
  const shownKeys = new Set(messages.map((m) => m.key))
  const belongsTo = (turnKey: string | undefined, key: string | null) =>
    key === null ? !turnKey || !shownKeys.has(turnKey) : turnKey === key
  // Only the newest reply's choices can still be answered, and not while a reply is on its way
  // or with no messages left today: a pick is the student's next message.
  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant')?.key
  const canPick = !isPending && assistant.remainingToday !== 0
  const surfacesFor = (key: string | null) =>
    assistant.surfaces
      .filter((surface) => belongsTo(surface.turnKey, key))
      .map((surface) => (
        <div key={surface.id} className="mt-1 min-w-0">
          <AssistantSurface
            surface={surface}
            onPick={
              canPick && (key === null || key === lastReply) && messages.at(-1)?.key === lastReply
                ? onAsk
                : undefined
            }
            onNavigate={onLeave}
          />
        </div>
      ))
  const actionsFor = (key: string | null) => (
    <>
      {surfacesFor(key)}
      {assistant.actionNotes
        .filter((note) => belongsTo(note.turnKey, key))
        .map((note) =>
          note.unknown ? (
            <div key={note.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p role="status" className="text-[13px] text-muted-foreground">
                {note.text}
              </p>
              <button
                type="button"
                className={cn(buttonVariants({ variant: 'neutral', size: 'sm' }), 'max-md:h-11')}
                onClick={() => void assistant.recheck(note.id)}
              >
                Check again
              </button>
            </div>
          ) : (
            <p key={note.id} role="status" className="text-[13px] text-muted-foreground">
              {note.text}
            </p>
          ),
        )}
      {assistant.pendingActions
        .filter((action) => belongsTo(action.turnKey, key))
        .map((action) => (
          <div key={action.id} className="mt-1">
            <ActionCard
              action={action}
              onConfirm={(edits) => void assistant.confirm(action.id, edits)}
              onCancel={() => void assistant.cancel(action.id)}
            />
          </div>
        ))}
    </>
  )
  const actions = (
    <>
      {actionsFor(null)}
      <div ref={bottomRef} />
    </>
  )

  // A chat that failed to load is not a new chat: no welcome or starters over it.
  if (messages.length === 0 && assistant.retry) return <div>{actions}</div>
  if (messages.length === 0) {
    return (
      <div className="grid gap-6">
        <p className="text-[15px] leading-relaxed text-ink">
          Hi! I can find notes, explain them and check your exams. What should we work on?
        </p>
        <div className="grid gap-2">
          <p className="text-[13px] text-muted-foreground">Try asking</p>
          <AiSuggestedPrompts
            prompts={starterQuestions(onPost)}
            onSelect={onAsk}
            // Nothing can be sent while the chat loads or with no messages left today.
            disabled={isPending || assistant.isLoading || assistant.remainingToday === 0}
          />
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Noto uses Google Gemini, and each message also sends your name and university. On the free
          tier, Google may use what you type to improve its products, so leave out private details.
        </p>
        {actions}
      </div>
    )
  }

  const last = messages.length - 1
  return (
    // grid-cols-1 (minmax(0, 1fr)) holds the column to the drawer; a plain grid column would grow
    // to the widest message and scroll the whole chat sideways.
    <div className="grid grid-cols-1 gap-2">
      {messages.map((turn, i) => {
        const streaming = isPending && i === last && turn.role === 'assistant'
        // A saved reply with no words and nothing under them (an older empty answer) would be an
        // empty bubble; its cards and notes still show.
        const empty =
          turn.role === 'assistant' &&
          !streaming &&
          !turn.content.trim() &&
          turn.steps.length === 0 &&
          turn.sources.length === 0 &&
          turn.points.length === 0
        if (empty) return <Fragment key={turn.key}>{actionsFor(turn.key)}</Fragment>
        return (
          <Fragment key={turn.key}>
            <AiMessage
              message={turn}
              streaming={streaming}
              showCopy={!streaming}
              footer={
                turn.role === 'assistant' ? (
                  <TurnFooter
                    turn={turn}
                    streaming={streaming}
                    onPoint={assistant.pointAt}
                    onUnpoint={assistant.clearPoint}
                    onOpenControl={onOpenControl}
                  />
                ) : undefined
              }
              onReveal={
                i === last
                  ? () => bottomRef.current?.scrollIntoView({ block: 'nearest' })
                  : undefined
              }
            />
            {turn.role === 'assistant' && actionsFor(turn.key)}
          </Fragment>
        )
      })}
      {isPending && messages[last]?.role === 'user' && <AiThinking />}
      {isPending && assistant.building && <SurfacePlaceholder kind={assistant.building} />}
      {actions}
    </div>
  )
}

/**
 * Noto pointing at a control (US-44 point_at): a ring around it and a cursor on its corner. It
 * follows the control while the page scrolls or resizes.
 */
/**
 * Where an element is on screen, kept up to date as the page scrolls, resizes or reflows. One
 * measurement a frame at most. Null without an element.
 */
function useElementBox(element: HTMLElement | null): DOMRect | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!element) return () => {}
      let frame = 0
      const schedule = () => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(onChange)
      }
      window.addEventListener('scroll', schedule, { capture: true, passive: true })
      window.addEventListener('resize', schedule, { passive: true })
      const observer = new ResizeObserver(schedule)
      observer.observe(element)
      observer.observe(document.documentElement)
      return () => {
        cancelAnimationFrame(frame)
        window.removeEventListener('scroll', schedule, { capture: true })
        window.removeEventListener('resize', schedule)
        observer.disconnect()
      }
    },
    [element],
  )
  // A string snapshot, so React sees "unchanged" when the box hasn't moved.
  const key = useSyncExternalStore(
    subscribe,
    () => {
      if (!element) return ''
      const { left, top, width, height } = element.getBoundingClientRect()
      return `${left} ${top} ${width} ${height}`
    },
    () => '',
  )
  return useMemo(() => {
    if (!key) return null
    const [left, top, width, height] = key.split(' ').map(Number)
    return new DOMRect(left, top, width, height)
  }, [key])
}

/** The ring and cursor on the control Noto pointed at. */
function PointAt({ rect }: { rect: DOMRect }) {
  return (
    <div data-testid="point-at" aria-hidden className="pointer-events-none">
      <div
        className="fixed z-60 rounded-xl ring-4 ring-brand/70 ring-offset-2 ring-offset-background motion-safe:animate-pulse"
        style={{
          left: rect.left - 4,
          top: rect.top - 4,
          width: rect.width + 8,
          height: rect.height + 8,
        }}
      />
      <svg
        className="fixed z-61 drop-shadow-md"
        style={{ left: rect.right - 18, top: rect.bottom - 10 }}
        width="28"
        height="28"
        viewBox="0 0 24 24"
      >
        <path
          d="M3 2l7 19 2.5-7.5L20 11z"
          fill="var(--color-brand)"
          stroke="white"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  )
}

/** Noto in a press-down button, bottom right (above the tab bar on phones). */
function NotoButton({ onOpen, pending }: { onOpen: () => void; pending: number }) {
  return (
    <div className="group fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 md:right-5 md:bottom-5">
      <span className="pointer-events-none absolute top-1/2 right-full mr-3 hidden -translate-y-1/2 items-center gap-2 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-background opacity-0 shadow-md transition-opacity group-hover:opacity-100 md:flex">
        Ask Noto
        <kbd className="rounded border border-background/30 px-1 font-mono text-[10px] font-normal">
          Ctrl J
        </kbd>
      </span>
      <button
        type="button"
        data-noto-button
        onClick={onOpen}
        aria-label={pending ? `Ask Noto, ${pending} waiting for your OK` : 'Ask Noto'}
        aria-keyshortcuts="Control+J Meta+J"
        className="relative grid size-14.5 place-items-center rounded-full border-2 border-line bg-surface shadow-[0_4px_0_var(--color-line)] transition-[transform,box-shadow] duration-100 ease-out focus-visible:ring-4 focus-visible:ring-sky/40 focus-visible:outline-none active:translate-y-1 active:shadow-none md:size-16"
      >
        {/* Noto is larger than the circle, so it is centred absolutely and clipped. */}
        <span className="relative size-full overflow-hidden rounded-full">
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
            <Noto
              mood="popIn"
              className="block size-[3.85rem] -translate-y-0.875 md:size-[4.4rem] md:-translate-y-1"
            />
          </span>
        </span>
        {pending > 0 && (
          <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-on-brand ring-2 ring-background">
            {pending}
          </span>
        )}
      </button>
    </div>
  )
}

/**
 * Noto, the Assistant (US-41 to US-44): a button on every page the app shell renders except chat,
 * and a drawer from the right edge (full screen on phones). It knows the page it was opened on.
 */
export function AssistantDrawer() {
  const [open, setOpen] = useState(false)
  // Where focus was when the drawer opened, to give it back on close.
  const focusBefore = useRef<HTMLElement | null>(null)
  const openDrawer = () => {
    focusBefore.current = document.activeElement as HTMLElement | null
    setOpen(true)
  }
  // Stays true once opened, so closing the drawer keeps the conversation loaded.
  const [opened, setOpened] = useState(false)
  if (open && !opened) setOpened(true)
  const assistant = useAssistant({ active: open || opened })
  const pathname = usePathname()
  const context = pageContextFor(pathname)
  const [showHistory, setShowHistory] = useState(false)
  // The student can leave the page out; that holds until they move to another page.
  const [pageLeftOutOn, setPageLeftOutOn] = useState<string | null>(null)
  const [shownPath, setShownPath] = useState(pathname)
  if (shownPath !== pathname) {
    setShownPath(pathname)
    setPageLeftOutOn(null)
  }
  const usePage = pageLeftOutOn !== pathname
  const [draft, setDraft] = useState('')
  const panelRef = useRef<HTMLElement>(null)

  // Ctrl/Cmd+J toggles, Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setOpen((o) => {
          if (!o) focusBefore.current = document.activeElement as HTMLElement | null
          return !o
        })
      } else if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Opening puts the cursor in the message box. Closing gives focus back to where it was, or to
  // the Noto button, so a keyboard user doesn't land at the top of the page.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) {
      wasOpen.current = true
      const t = setTimeout(
        () => panelRef.current?.querySelector('textarea')?.focus({ preventScroll: true }),
        300,
      )
      return () => clearTimeout(t)
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    const back = focusBefore.current
    if (back?.isConnected && !panelRef.current?.contains(back)) back.focus({ preventScroll: true })
    else document.querySelector<HTMLElement>('[data-noto-button]')?.focus({ preventScroll: true })
  }, [open])

  const sharedPage = usePage && context && context.route !== '/' ? context : null
  const pageLabel = context?.postId ? 'this note' : context?.courseId ? 'this course' : null
  const ask = (text: string) => {
    setShowHistory(false)
    void assistant.send(text, usePage ? context : null)
  }
  // Uses the control Noto pointed at. On a phone the drawer covers the page, so it closes.
  // A link opens its page by itself. The search box is used where it is, so it gets focus. On a
  // phone the drawer covers the page, so it closes either way.
  const closeOnPhone = () => {
    if (window.matchMedia?.('(max-width: 767px)').matches) setOpen(false)
  }
  const openControl = (target: string) => {
    assistant.clearPoint()
    if (!guideControl(target)?.href) {
      const field = findGuideElement(target)
      field?.focus()
      // Closing gives focus back to where it was; here that is the field just focused.
      if (field) focusBefore.current = field
    }
    closeOnPhone()
  }
  const turnedOff = assistant.enabled === false
  // Every message would be refused until midnight UTC, so the box makes way for when it's back.
  const usedUp = assistant.remainingToday === 0
  // Read from the page on each render: the control can come and go as the student moves around.
  const pointed = assistant.pointTarget ? findGuideElement(assistant.pointTarget) : null
  // Pointed at something this screen doesn't show (the calendar on a phone): name it, and say
  // where the way there is.
  const missing = assistant.pointTarget && !pointed ? guideControl(assistant.pointTarget) : null
  // One measurement for the ring and the drawer's half, kept up to date on scroll and resize.
  const pointedBox = useElementBox(pointed)
  const pointedHalf = pointedBox
    ? (pointedBox.top + pointedBox.bottom) / 2 < window.innerHeight / 2
      ? 'top'
      : 'bottom'
    : null
  // Full screen on a phone, the drawer is a modal: the page behind it is inert, so Tab and screen
  // readers stay in it. Sharing the screen with a control it points at, the page stays usable.
  const isPhone = useMediaQuery('(max-width: 767px)')
  const modal = open && isPhone && !pointedHalf
  useEffect(() => {
    if (!modal || !panelRef.current) return
    return inertOutside(panelRef.current)
  }, [modal])
  const icon = 'text-ink/80 hover:bg-surface-2 hover:text-ink'

  return (
    <>
      {pointedBox && <PointAt rect={pointedBox} />}
      {!open && <NotoButton onOpen={openDrawer} pending={assistant.pendingActions.length} />}
      <aside
        ref={panelRef}
        data-noto
        role={modal ? 'dialog' : undefined}
        aria-modal={modal || undefined}
        aria-label="Noto"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'fixed inset-0 z-50 bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          'md:inset-y-0 md:right-0 md:left-auto md:w-100 md:border-l md:border-line md:pt-0 md:pb-0 md:shadow-[-16px_0_40px_-20px_rgb(10_16_32/0.35)]',
          open ? 'translate-x-0' : 'pointer-events-none translate-x-full',
          // On a phone the drawer covers the page, so it takes the half the control isn't in.
          pointedHalf === 'top' && 'max-md:top-1/2 max-md:border-t max-md:border-line',
          pointedHalf === 'bottom' && 'max-md:bottom-1/2 max-md:border-b max-md:border-line',
        )}
      >
        <div className="flex h-full min-h-0 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-4 md:h-16">
            <Noto mood={assistant.isPending ? 'think' : 'wave'} className="size-7 shrink-0" />
            <h2 className="flex-1 text-[15px] font-semibold text-ink">Noto</h2>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Past chats"
              aria-pressed={showHistory}
              className={cn(icon, 'max-md:size-11')}
              onClick={() => setShowHistory((s) => !s)}
            >
              <History aria-hidden />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="New chat"
              className={cn(icon, 'max-md:size-11')}
              onClick={() => {
                setShowHistory(false)
                assistant.newChat()
              }}
            >
              <Plus aria-hidden />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Close (Esc)"
              className={cn(icon, 'max-md:size-11')}
              onClick={() => setOpen(false)}
            >
              <X aria-hidden />
            </Button>
          </header>

          <div
            className={cn(
              'flex-1 overflow-y-auto overscroll-contain px-5',
              // The list's rows bring their own padding; the chat needs room above the first message.
              showHistory ? 'py-2' : 'py-6',
            )}
            aria-live="polite"
          >
            {turnedOff ? (
              <Notice tone="info">Noto is turned off right now. Check back later.</Notice>
            ) : showHistory ? (
              <PastChats assistant={assistant} onPicked={() => setShowHistory(false)} />
            ) : (
              <Conversation
                assistant={assistant}
                onAsk={ask}
                onPost={Boolean(context?.postId)}
                onOpenControl={openControl}
                onLeave={closeOnPhone}
              />
            )}
          </div>

          {!turnedOff && (
            <div className="grid gap-2 px-4 pt-2 pb-3">
              {assistant.unavailable && (
                <Notice tone="warning">
                  Noto is busy or switched off right now. It usually comes back within a few
                  minutes.
                </Notice>
              )}
              {missing && (
                <p role="status" className="px-1 text-[13px] text-muted-foreground">
                  {missing.label} isn’t on this screen.
                  {missing.href && ` Open ${missing.label} in the reply takes you there.`}
                </p>
              )}
              {/* At the limit a refused message only repeats the notice below, but a chat that
                  failed to load still needs its error and Try again. */}
              {assistant.error && (!usedUp || assistant.retry) && (
                <div
                  role="alert"
                  className="flex items-center gap-2.5 rounded-(--r-s) bg-brand-soft px-3 py-2 text-[13.5px] leading-snug text-ink"
                >
                  <AlertTriangle aria-hidden className="size-4 shrink-0 text-brand-edge" />
                  <p className="min-w-0 flex-1">{assistant.error}</p>
                  {assistant.retry && (
                    <Button size="sm" className="shrink-0 max-md:h-11" onClick={assistant.retry}>
                      Try again
                    </Button>
                  )}
                </div>
              )}
              {sharedPage && pageLabel && (
                <p className="flex min-w-0 items-center gap-1.5 px-1 text-[13px] text-muted-foreground">
                  <span className="truncate">Using {pageLabel}</span>
                  <button
                    type="button"
                    aria-label="Don't use this page"
                    className="grid size-6 shrink-0 place-items-center rounded text-ink/80 hover:bg-surface-2 hover:text-ink max-md:size-11"
                    onClick={() => setPageLeftOutOn(pathname)}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </p>
              )}
              {usedUp ? (
                <Notice tone="info">
                  You’ve used today’s messages. Noto is back tomorrow, and your past chats stay here
                  to read.
                </Notice>
              ) : (
                <>
                  <AiComposer
                    onSend={ask}
                    disabled={assistant.isPending || assistant.isLoading}
                    placeholder="Ask Noto"
                    maxLength={ASSISTANT_LIMITS.messageMax}
                    value={draft}
                    onValueChange={setDraft}
                  />
                  <p className="px-1 text-center text-xs text-muted-foreground">
                    Noto can make mistakes.
                    {assistant.remainingToday !== undefined &&
                      ` ${assistant.remainingToday} ${assistant.remainingToday === 1 ? 'message' : 'messages'} left today.`}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
