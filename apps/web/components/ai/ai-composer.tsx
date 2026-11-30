'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

interface AiComposerProps {
  /** Receives the trimmed text. The composer clears itself first, then refocuses once this settles. */
  onSend: (text: string) => void | Promise<void>
  /** True while an answer is on its way: sending is blocked so a second question cannot race it. */
  disabled?: boolean
  placeholder?: string
  maxLength?: number
  /**
   * The draft, when the host keeps it. A panel that unmounts its composer on close loses the draft
   * unless the host holds it; leave both props out and the composer keeps its own.
   */
  value?: string
  onValueChange?: (value: string) => void
}

/**
 * The box a student types a question into. Enter sends and Shift+Enter starts a new line.
 *
 * Owns the draft text and nothing else, so the same composer serves a post's panel, a chat room
 * and a site-wide assistant: each passes what to do with the question.
 */
export function AiComposer({
  onSend,
  disabled = false,
  placeholder = 'Ask a question…',
  maxLength = 500,
  value,
  onValueChange,
}: AiComposerProps) {
  const [ownInput, setOwnInput] = useState('')
  const controlled = value !== undefined
  const input = controlled ? value : ownInput
  const setInput = (next: string) => {
    if (!controlled) setOwnInput(next)
    onValueChange?.(next)
  }
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  async function send() {
    const text = input.trim()
    if (!text || disabled) return
    setInput('')
    await onSend(text)
    textareaRef.current?.focus()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // The Enter that finishes a character in an IME (Thai, Japanese) is not a send.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  return (
    <div className="flex gap-2 items-end">
      <Textarea
        ref={textareaRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        // 16px on phones: iOS zooms the page into any smaller text box on focus.
        className="resize-none min-h-10 max-h-32 text-base md:text-sm"
        rows={1}
        disabled={disabled}
        maxLength={maxLength}
      />
      <Button
        size="icon"
        variant="ghost"
        onClick={send}
        disabled={!input.trim() || disabled}
        className="shrink-0 max-md:size-11"
        aria-label="Send"
      >
        <Send className="size-4" />
      </Button>
    </div>
  )
}
