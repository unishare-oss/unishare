'use client'

import { POST_LIMITS } from '@unishare/config'

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/page-header'
import { LoadingSpinner } from '@/components/shared/loading-spinner'
import { DESCRIPTION_TOO_LONG, DetailsStep, TITLE_TOO_LONG } from '@/components/posts/details-step'
import { charCount } from '@/lib/text-limit'
import { FilesStep } from '@/components/posts/files-step'
import { Button } from '@/components/ui/button'
import type { CreatePostFormValues } from '@/lib/posts/form-types'
import { uploadPostFile } from '@/lib/posts/upload-post-file'
import { useUploadStore } from '@/lib/store'
import {
  addExamYearIssueIfPresent,
  externalUrlSchema,
  moduleNumberSchema,
  semesterSchema,
  yearSchema,
} from '@/lib/posts/form-schema'
import { type PostDetailEntity } from '@/src/lib/api/generated/unishareAPI.schemas'
import {
  usePostsControllerFindOne,
  usePostsControllerUpdate,
} from '@/src/lib/api/generated/posts/posts'
import {
  useFilesControllerConfirmUpload,
  useFilesControllerRemove,
} from '@/src/lib/api/generated/files/files'

const baseEditPostSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(POST_LIMITS.titleMin, `Title must be at least ${POST_LIMITS.titleMin} characters`)
      .refine((v) => charCount(v) <= POST_LIMITS.titleMax, TITLE_TOO_LONG),
    description: z
      .string()
      .trim()
      .refine((v) => charCount(v) <= POST_LIMITS.descriptionMax, DESCRIPTION_TOO_LONG),
    year: yearSchema,
    semester: semesterSchema,
    moduleNum: moduleNumberSchema,
    examYear: z.string(),
    externalUrl: externalUrlSchema,
  })
  .superRefine((values, ctx) => {
    addExamYearIssueIfPresent(values.examYear, ctx)
  })

const emptyValues: CreatePostFormValues = {
  postType: null,
  selectedDept: '',
  selectedCourse: '',
  title: '',
  description: '',
  isAnonymous: false,
  year: '',
  semester: '',
  moduleNum: '',
  examYear: '',
  externalUrl: '',
  files: [],
  tags: [],
}

function postToFormValues(post: PostDetailEntity): CreatePostFormValues {
  return {
    postType: post.type,
    selectedDept: post.course.department.id,
    selectedCourse: post.course.id,
    title: post.title ?? '',
    description: post.description ?? '',
    isAnonymous: post.isAnonymous ?? false,
    year: post.year != null ? String(post.year) : '',
    semester: post.semester != null ? String(post.semester) : '',
    moduleNum: post.moduleNumber != null ? String(post.moduleNumber) : '',
    examYear: post.examYear != null ? String(post.examYear) : '',
    externalUrl: post.externalUrl ?? '',
    files: [],
    tags: post.tags?.map((t) => t.name) ?? [],
  }
}

export default function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [removedFileIds, setRemovedFileIds] = useState<Set<string>>(new Set())
  const enqueueUploads = useUploadStore((s) => s.enqueue)

  // Keep validation live so "Save changes" only enables when the current edited values are valid.
  const form = useForm<CreatePostFormValues>({ defaultValues: emptyValues, mode: 'onChange' })
  const { isDirty, isValid } = form.formState

  const { data: post, isLoading } = usePostsControllerFindOne(id, {
    query: {
      select: (response) => response.data,
    },
  })

  const postType = post?.type ?? null

  const { mutateAsync: updatePost, isPending: isUpdatingPost } = usePostsControllerUpdate()
  const { mutateAsync: confirmUpload, isPending: isConfirmingFile } =
    useFilesControllerConfirmUpload()
  const { mutateAsync: removeFile, isPending: isRemovingFile } = useFilesControllerRemove()

  useEffect(() => {
    if (post) {
      if (!post.isOwner) {
        router.replace(`/posts/${id}`)
        return
      }
      form.reset(postToFormValues(post))
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNewFiles([])
      setRemovedFileIds(new Set())
    }
    // Only reset when post.id changes (first load)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id])

  const canSubmit = isValid
  const hasFileChanges = newFiles.length > 0 || removedFileIds.size > 0
  const hasChanges = isDirty || hasFileChanges
  const isSubmitting = isUpdatingPost || isConfirmingFile || isRemovingFile

  // Toggle staged removal for an existing file id.
  // First click marks it for deletion on save, second click would undo that mark.
  function toggleRemove(fileId: string) {
    setRemovedFileIds((prev) => {
      const next = new Set(prev)
      if (next.has(fileId)) {
        next.delete(fileId)
      } else {
        next.add(fileId)
      }
      return next
    })
  }

  async function handleSubmit() {
    if (!post) return

    const formValues = form.getValues()
    const parsed = baseEditPostSchema.safeParse(formValues)
    if (!parsed.success) {
      void form.trigger()
      return
    }

    try {
      const { data: updatedPost } = await updatePost({
        id,
        data: {
          title: formValues.title.trim(),
          description: formValues.description.trim(),
          isAnonymous: formValues.isAnonymous,
          externalUrl: formValues.externalUrl?.trim() ?? '',
          year: Number(formValues.year),
          semester: Number(formValues.semester),
          moduleNumber: Number(formValues.moduleNum),
          examYear: formValues.examYear ? Number(formValues.examYear) : undefined,
          tags: formValues.tags.length > 0 ? formValues.tags : [],
        },
      })

      // The post update may already have removed a copy whose source URL changed.
      for (const file of updatedPost.files) {
        if (removedFileIds.has(file.id)) await removeFile({ postId: id, fileId: file.id })
      }

      const BG_THRESHOLD = 10 * 1024 * 1024 // 10MB
      const smallFiles = newFiles.filter((f) => f.size <= BG_THRESHOLD)
      const largeFiles = newFiles.filter((f) => f.size > BG_THRESHOLD)

      await Promise.all(
        smallFiles.map(async (file) => {
          const uploadedFile = await uploadPostFile(file)
          await confirmUpload({ postId: id, data: uploadedFile })
        }),
      )

      if (largeFiles.length > 0) {
        enqueueUploads(id, largeFiles)
      }

      toast.success('Post updated')
      router.push(`/posts/${id}`)
    } catch {
      toast.error('Could not update post')
    }
  }

  if (isLoading || !post || !post.isOwner) {
    return (
      <div className="flex min-h-screen flex-col">
        <PageHeader title="Edit Post" />
        <div className="flex flex-1 items-center justify-center bg-card">
          <LoadingSpinner className="size-20" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col">
      <PageHeader title="Edit Post" />

      <div className="flex-1 bg-card">
        <div className="mx-auto max-w-[720px] px-6 py-8">
          <div className="mb-8 flex items-start justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-semibold tracking-tight text-foreground">
                Edit post
              </h1>
              <p className="mt-2 text-sm text-text-muted">
                Type and course stay fixed after publishing. You can update details and attachments.
              </p>
            </div>
            <Link
              href={`/posts/${id}`}
              className="inline-flex h-9 items-center rounded-[6px] px-4 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted"
            >
              Cancel
            </Link>
          </div>

          <div className="mb-8 grid gap-4 rounded-[6px] border border-border bg-background px-4 py-4 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-text-muted">Type</p>
              <p className="mt-1 text-sm font-medium text-foreground">
                {post.type === 'NOTE' ? 'Lecture Note' : 'Past Exam'}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
                Course
              </p>
              <p className="mt-1 text-sm font-medium text-foreground">
                {post.course.code} · {post.course.name}
              </p>
            </div>
          </div>

          <DetailsStep form={form} postType={postType} />

          <FilesStep
            items={[
              ...post.files
                .filter((file) => !removedFileIds.has(file.id))
                .map((file) => ({
                  id: `existing:${file.id}`,
                  name: file.name,
                  size: file.size,
                  mimeType: file.mimeType,
                })),
              ...newFiles.map((file, index) => ({
                id: `new:${index}`,
                name: file.name,
                size: file.size,
                mimeType: file.type,
              })),
            ]}
            disabled={isSubmitting}
            onAddFiles={(files) => {
              setNewFiles((prev) => [...prev, ...files])
            }}
            onRemove={(itemId) => {
              if (itemId.startsWith('existing:')) {
                toggleRemove(itemId.replace('existing:', ''))
                return
              }
              const fileIndex = Number(itemId.replace('new:', ''))
              setNewFiles((prev) => prev.filter((_, index) => index !== fileIndex))
            }}
          />

          <div className="mt-10 flex items-center justify-end gap-3 border-t border-border pt-6">
            <Button variant="ghost" asChild>
              <Link href={`/posts/${id}`}>Cancel</Link>
            </Button>
            <Button
              type="button"
              disabled={!canSubmit || !hasChanges || isSubmitting}
              onClick={() => void handleSubmit()}
              variant="brand"
            >
              {isSubmitting ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
