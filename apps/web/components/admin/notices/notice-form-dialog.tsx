'use client'

import { NOTICE_LIMITS } from '@unishare/config'

import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useUniversitiesControllerFindAll } from '@/src/lib/api/generated/universities/universities'
import type { CreateSiteNoticeDto } from '@/src/lib/api/generated/unishareAPI.schemas'

export const NOTICE_MESSAGE_MAX = NOTICE_LIMITS.messageMax
// Radix Select has no empty value, so "everyone" needs a stand-in.
const EVERYONE = 'ALL'

const noticeSchema = z
  .object({
    kind: z.enum(['MAINTENANCE', 'ANNOUNCEMENT']),
    message: z
      .string()
      .trim()
      .min(NOTICE_LIMITS.messageMin, `Write at least ${NOTICE_LIMITS.messageMin} characters`)
      .max(NOTICE_MESSAGE_MAX, `Keep it under ${NOTICE_MESSAGE_MAX} characters`),
    linkUrl: z
      .string()
      .trim()
      .max(NOTICE_LIMITS.linkUrlMax)
      .refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Use a full https:// link'),
    linkLabel: z.string().trim().max(NOTICE_LIMITS.linkLabelMax),
    universityId: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
  })
  .refine((v) => !v.endsAt || !v.startsAt || new Date(v.endsAt) > new Date(v.startsAt), {
    path: ['endsAt'],
    message: 'End after it starts',
  })

type NoticeFormValues = z.infer<typeof noticeSchema>

const EMPTY: NoticeFormValues = {
  kind: 'ANNOUNCEMENT',
  message: '',
  linkUrl: '',
  linkLabel: '',
  universityId: EVERYONE,
  startsAt: '',
  endsAt: '',
}

const labelClass = 'font-mono text-[11px] uppercase tracking-wider text-text-muted block mb-1.5'

/** The form's values as the API wants them: blanks left out, local times sent as ISO. */
export function toCreateNoticeDto(values: NoticeFormValues): CreateSiteNoticeDto {
  return {
    kind: values.kind,
    message: values.message,
    ...(values.linkUrl && { linkUrl: values.linkUrl }),
    ...(values.linkUrl && values.linkLabel && { linkLabel: values.linkLabel }),
    ...(values.universityId !== EVERYONE && { universityId: values.universityId }),
    ...(values.startsAt && { startsAt: new Date(values.startsAt).toISOString() }),
    ...(values.endsAt && { endsAt: new Date(values.endsAt).toISOString() }),
  }
}

interface NoticeFormDialogProps {
  open: boolean
  onClose: () => void
  /** Rejects when the save fails; the dialog then stays open and the caller shows the error. */
  onSubmit: (data: CreateSiteNoticeDto) => Promise<unknown>
}

export function NoticeFormDialog({ open, onClose, onSubmit }: NoticeFormDialogProps) {
  const form = useForm<NoticeFormValues>({
    resolver: zodResolver(noticeSchema),
    defaultValues: EMPTY,
  })

  useEffect(() => {
    if (open) form.reset(EMPTY)
  }, [open, form])

  const { data: universities } = useUniversitiesControllerFindAll({
    query: { select: (r) => r.data, enabled: open },
  })

  const saving = form.formState.isSubmitting

  async function handleSubmit(values: NoticeFormValues) {
    try {
      await onSubmit(toCreateNoticeDto(values))
      onClose()
    } catch {
      // Kept open so the admin can fix it and try again
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New notice</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <span className={labelClass}>Kind</span>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full min-w-0" aria-label="Kind">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="ANNOUNCEMENT">Announcement</SelectItem>
                        <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="universityId"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <span className={labelClass}>Shown to</span>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full min-w-0" aria-label="Shown to">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={EVERYONE}>Everyone</SelectItem>
                        {(universities ?? []).map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.shortName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <label htmlFor="notice-message" className={labelClass}>
                    Message
                  </label>
                  <FormControl>
                    <Textarea
                      id="notice-message"
                      autoFocus
                      rows={3}
                      maxLength={NOTICE_MESSAGE_MAX}
                      placeholder="e.g. UniShare will be down for maintenance tonight from 22:00 to 23:00."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-3">
              <FormField
                control={form.control}
                name="linkUrl"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <label htmlFor="notice-link" className={labelClass}>
                      Link (optional)
                    </label>
                    <FormControl>
                      <Input id="notice-link" type="url" placeholder="https://" {...field} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="linkLabel"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <label htmlFor="notice-link-label" className={labelClass}>
                      Link text
                    </label>
                    <FormControl>
                      <Input
                        id="notice-link-label"
                        maxLength={NOTICE_LIMITS.linkLabelMax}
                        placeholder="Read more"
                        {...field}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="startsAt"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <label htmlFor="notice-starts" className={labelClass}>
                      Starts
                    </label>
                    <FormControl>
                      <Input id="notice-starts" type="datetime-local" {...field} />
                    </FormControl>
                    <p className="text-xs text-text-muted">Blank: now</p>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="endsAt"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <label htmlFor="notice-ends" className={labelClass}>
                      Ends
                    </label>
                    <FormControl>
                      <Input id="notice-ends" type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage className="text-xs" />
                    {!form.formState.errors.endsAt && (
                      <p className="text-xs text-text-muted">Blank: until you end it</p>
                    )}
                  </FormItem>
                )}
              />
            </div>

            <div className="flex items-center gap-3 justify-end mt-1">
              <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} variant="brand">
                Publish
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
