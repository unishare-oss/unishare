import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { SendAssistantMessageDto } from './send-assistant-message.dto'
import { RenameConversationDto } from './rename-conversation.dto'

async function errorsFor<T extends object>(cls: new () => T, body: object) {
  return validate(plainToInstance(cls, body))
}

describe('SendAssistantMessageDto', () => {
  it('accepts 1 to 4000 characters', async () => {
    expect(await errorsFor(SendAssistantMessageDto, { text: 'a' })).toHaveLength(0)
    expect(await errorsFor(SendAssistantMessageDto, { text: 'a'.repeat(4000) })).toHaveLength(0)
  })

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['4001 characters', 'a'.repeat(4001)],
  ])('refuses a message that is %s', async (_name, text) => {
    expect(await errorsFor(SendAssistantMessageDto, { text })).not.toHaveLength(0)
  })
})

describe('RenameConversationDto', () => {
  it('accepts a title of 1 to 80 characters', async () => {
    expect(await errorsFor(RenameConversationDto, { title: 'Exam prep' })).toHaveLength(0)
  })

  it.each([
    ['empty', ''],
    ['81 characters', 'a'.repeat(81)],
  ])('refuses a title that is %s', async (_name, title) => {
    expect(await errorsFor(RenameConversationDto, { title })).not.toHaveLength(0)
  })
})
