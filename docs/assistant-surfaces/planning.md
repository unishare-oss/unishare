# Interactive replies in Noto

## Feature overview

Noto can answer with something the student uses, not only text:

1. **Practice quiz**: "quiz me on this note" draws the same quiz as a post's AI chat, inside the
   drawer.
2. **Editable action cards**: the comment and note-request cards show their text in a field, so
   the student can fix the wording before confirming. Each card's button says what it does
   ("Post comment", "Save post", "Change to Love") instead of Do it.
3. **Choices**: when Noto needs the student to pick (which course, which post), it shows buttons.
   A tap sends that option as the student's next message.
4. **Flashcards**: cards about a post, written on the server from its AI summary, with a Show
   answer button.
5. **Exam and course lists**: list_my_exams and list_my_courses also draw a card per exam (date
   and room formatted) or course (with Open).

Surfaces use A2UI (`@a2ui/react`, basic catalog v1.0) and the existing `A2uiSurfaces` component.
The editable cards do not: they are a React form drawn from what each write tool declares (see
below), so a new write tool gets an editable card without new UI code.

## API design

**A surface is built by the server, never by Gemini.** Gemini supplies content (questions, card
text, option labels) as function arguments; a builder checks it and fixes the layout. All text
goes into `Text` components, which render as plain text. No surface uses Image, Video, Audio or
`openUrl`.

New functions (`agent-tools/surface-tools.ts`, assistant surface only):

| Function          | Kind | Input                                      | Draws                           |
| ----------------- | ---- | ------------------------------------------ | ------------------------------- |
| `practice_quiz`   | read | `postId`, `count` (1-5)                    | the post quiz (shared builder)  |
| `show_flashcards` | read | `postId`, `count` (1-12)                   | flashcards (shared builder)     |
| `ask_choice`      | ui   | `question` ≤200, `options` (2-6, each ≤80) | a question with one button each |

`list_my_exams` and `list_my_courses` gain a `surface()` hook, like `sources()`, that draws their
result. `list_my_courses` adds each course's id so Open can link to `/courses/:id`.

`practice_quiz` follows `FEATURE_AI_CHAT` and reuses `PostsService.practiceQuiz`, so its access
gate and question checks are the post quiz's.

What Gemini hears back is short: what was shown, never the A2UI JSON. After `ask_choice` it is told
to stop and wait for the pick.

**Stream**: a new event `{ type: 'surface', id, kind, messages, answers? }`. `answers` carries what
the student reveals or checks (quiz answers, flashcard backs), outside the surface, as the post
quiz does.

**Routes**:

| Route                             | Change                                                                     |
| --------------------------------- | -------------------------------------------------------------------------- |
| `GET /conversations/:id/surfaces` | New: the chat's surfaces, to draw them again after a reload                |
| `POST /actions/:id/confirm`       | Optional body `{ edits: { body } }` or `{ edits: { title, description } }` |
| `GET /conversations/:id/actions`  | Each action also returns `editable`: the fields the card may change        |

**Editable fields are declared on the tool**: a write tool marks a field in its zod schema with
`editable(schema, 'Comment', { multiline })` (`agent-tools/fields.ts`); its length comes from the
same schema. The marks are stripped from what Gemini is told. `describe()` also returns the
button's words (`confirmLabel`), saved on the action.

**Confirming with edits**: only the fields the tool marks editable are taken; the merged
arguments are parsed with the tool's own schema and described again (which re-checks the target
is visible), and the new arguments and summary are saved in the same update that claims the action.
The audit entry records the arguments that ran, with `editedOnCard`.

## Data model

```prisma
model AssistantSurface {
  id             String   @id @default(cuid())
  conversationId String
  kind           String   // practice_quiz | flashcards | choice | exams | courses
  messages       Json     // A2UI messages
  answers        Json?    // what the student reveals or checks
  createdAt      DateTime @default(now())
  conversation   AssistantConversation @relation(..., onDelete: Cascade)
  @@index([conversationId, createdAt])
}
```

Plus `AssistantAction.confirmLabel String?` (null on older actions, shown as Do it).

Two additive migrations. A surface shows under the reply saved after it, as actions do. What the
student picked inside a surface is not saved: a reload starts the quiz again.

## Folder structure

```
apps/api/src/modules/
  agent-tools/surface-tools.ts         practice_quiz, show_flashcards, ask_choice
  agent-tools/surfaces/                one builder per kind, with validatePayload specs
  ai-summary/practice-quiz-surface.ts  unchanged, shared
  assistant/                           surface event, table, route, confirm with edits
apps/web/
  components/assistant/assistant-surface.tsx  draws one surface and handles its actions
  components/assistant/assistant-drawer.tsx   surfaces under replies, editable ActionCard
  lib/practice-quiz/, lib/assistant/          marking, revealing, safe Open links
```

## Trade-offs

- **Editable cards in React, not A2UI, drawn from the tool's schema.** The card's layout is ours,
  but which fields it shows, their labels and limits come from the write tool, so there is no
  per-tool card code. A2UI would add a second way to draw the same card without adding anything.
- **The server writes the flashcards, as it writes the quiz.** The first version had Gemini write
  them as function arguments after reading the post. That meant a slow read step (the post's AI
  chat, through the proxy) and a long reply of arguments, and on dev it ran for minutes. Now
  `show_flashcards` takes a post id, and one validated call writes the cards from the post's
  summary (`AiSummaryService.generateFlashcards`, with a retry). The cost is that the cards only
  cover what the summary covers, as the quiz does.
- **A tap on a choice is a message.** It counts toward the 50 a day like a typed one; what it
  saves is typing and a misread question, not a message.
- **Answers reach the browser**, as for the post quiz. Fine for self-study: nothing is graded or
  saved.
- **Search and saved-post results get no list surface.** The "posts consulted" chip already links
  them.
- **Open only goes to `/courses/:id`**, built by the client from an id, never a URL from the
  surface.

## Step-by-step implementation plan

1. Fix the comment and request limits in write-tools to come from `@unishare/config`.
2. API: `AssistantSurface` table and migration, the `surface` event, saving surfaces, and the
   surfaces route.
3. API: the builders and the three new functions, the list hooks, and prompt updates.
4. API: editable fields on write tools, confirm with edits, `editable` on actions.
5. Regenerate `openapi.json` and the client.
6. Web: the stream event, surfaces in the hook and drawer, and the `AssistantSurface` component with
   check, reveal, pick and open.
7. Web: the editable `ActionCard`.
8. Tests for each step, then one PR to `dev`.
