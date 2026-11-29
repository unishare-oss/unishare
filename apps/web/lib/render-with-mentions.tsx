import { Fragment } from 'react'
import Link from 'next/link'
import { splitMentions, type MentionPerson } from '@/lib/mentions'
import { renderWithLinks } from '@/lib/render-with-links'

const mentionClassName = 'font-semibold text-primary'

/** A comment's text: each mentioned "@Name" in bold, the rest with its links. */
export function renderWithMentions(
  text: string,
  mentions: MentionPerson[],
  linkClassName?: string,
) {
  const idByName = new Map<string, string>()
  for (const mention of mentions) {
    if (!idByName.has(mention.name)) idByName.set(mention.name, mention.id)
  }

  return splitMentions(
    text,
    mentions.map((mention) => mention.name),
  ).map((part, index) => {
    if (part.mention) {
      const id = idByName.get(part.text.slice(1))

      return id ? (
        <Link key={index} href={`/users/${id}`} className={`${mentionClassName} hover:underline`}>
          {part.text}
        </Link>
      ) : (
        <span key={index} className={mentionClassName}>
          {part.text}
        </span>
      )
    }

    return <Fragment key={index}>{renderWithLinks(part.text, linkClassName)}</Fragment>
  })
}
