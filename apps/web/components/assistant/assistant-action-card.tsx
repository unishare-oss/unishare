'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { PendingAction } from '@/hooks/use-assistant'
import { ActionIcon } from '@/components/assistant/action-icon'
import { charCount, clampChars } from '@/lib/text-limit'

/**
 * What Noto wants to do, waiting for the student. The button says what it will do ("Post
 * comment"), and any words the action lists as editable can be changed first. Only the fields the
 * student changed are sent back with the confirm: the server checks them again, so this is a
 * convenience, not the rule.
 */
export function ActionCard({
  action,
  onConfirm,
  onCancel,
}: {
  action: PendingAction
  onConfirm: (edits?: Record<string, string>) => void
  onCancel: () => void
}) {
  const id = useId()
  const fields = action.editable ?? []
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.value])),
  )

  const changed = fields.filter((field) => values[field.key] !== field.value)
  // A required field can't be emptied: there would be nothing to post.
  const empty = fields.filter((field) => field.required && !values[field.key]?.trim())
  const confirm = () =>
    onConfirm(
      changed.length > 0
        ? Object.fromEntries(changed.map((field) => [field.key, values[field.key]]))
        : undefined,
    )

  return (
    <div className="grid gap-3 rounded-xl bg-brand-soft/60 p-4">
      <p className="text-[15px] leading-snug wrap-break-word whitespace-pre-line text-ink">
        {action.summary}
      </p>
      {fields.length > 0 && (
        <div className="grid gap-3">
          {fields.map((field) => {
            const fieldId = `${id}-${field.key}`
            const value = values[field.key] ?? ''
            const Control = field.multiline ? Textarea : Input
            return (
              <div key={field.key} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor={fieldId} className="text-[13px] font-medium text-ink">
                    {field.label}
                  </label>
                  <span className="text-xs text-muted-foreground" aria-hidden>
                    {charCount(value)}/{field.maxLength}
                  </span>
                </div>
                <Control
                  id={fieldId}
                  value={value}
                  aria-invalid={empty.includes(field) || undefined}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [field.key]: clampChars(e.target.value, field.maxLength),
                    }))
                  }
                  className="bg-surface"
                />
              </div>
            )
          })}
          {changed.length > 0 && (
            <p className="text-[13px] text-muted-foreground">
              You changed the words. The line above is Noto’s first draft; yours is used.
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          className="max-md:h-11"
          variant="brand"
          disabled={empty.length > 0}
          onClick={confirm}
        >
          <ActionIcon name={action.confirmIcon} />
          {action.confirmLabel || 'Do it'}
        </Button>
        <Button size="sm" variant="neutral" className="max-md:h-11" onClick={onCancel}>
          Not now
        </Button>
      </div>
    </div>
  )
}
