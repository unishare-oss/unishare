# Noto, the Unishare Assistant

## Overview

Noto is a Gemini chat for signed-in students. It lives in a drawer that opens from a button on every page except chat. It can look things up in Unishare, explain a note, list a student's courses, exams and saved posts, and point at controls on the page, such as Share a note. It can also propose a comment, reaction, save or note request, but nothing changes until the student clicks "Do it" on the card.

The work is tracked in Uniloom as feature US-40, in four slices, each with its own SPEC:

- US-41: saved conversations, streamed replies, the daily limit and the off switch
- US-42: the read functions, shared with the MCP server
- US-43: actions that wait for the student's confirmation
- US-44: the drawer, the page context and pointing

This file is the short version. The SPECs hold the full function tables, flows and edge cases.

## API design

All routes are under `/api/assistant` and need a session. Guests get 403.

| Route                              | What it does                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET /status`                      | Whether Noto is on, and how many messages the student has left today                              |
| `GET /conversations`               | The student's chats, most recently used first                                                     |
| `POST /conversations`              | Starts a chat                                                                                     |
| `PATCH /conversations/:id`         | Renames a chat. Its place in the list doesn't change                                              |
| `DELETE /conversations/:id`        | Deletes a chat and its messages (204)                                                             |
| `GET /conversations/:id/messages`  | A chat's messages, with the controls each reply pointed at                                        |
| `POST /conversations/:id/messages` | Sends a message and streams the reply over SSE. Left out of OpenAPI, like the post AI chat stream |
| `GET /conversations/:id/actions`   | A chat's action cards and what happened to them                                                   |
| `POST /actions/:id/confirm`        | Runs a proposed action once, with its saved arguments                                             |
| `POST /actions/:id/cancel`         | Cancels a proposed action                                                                         |

The stream sends `text`, `tool_call` (a status line), `sources` (posts the answer used), `action` (a card), `point` (a control to ring) and finally `done`. If something goes wrong partway, it sends an `error` event.

Gemini calls functions from one shared list in `apps/api/src/modules/agent-tools`, which the MCP server also uses. Read functions run as the student, in their university scope. Write functions only save a pending action. `point_at` runs nothing on the server.

Settings: `ASSISTANT_GEMINI_API_KEY` (empty turns Noto off), `ASSISTANT_GEMINI_BASE_URL` (a Gemini-compatible proxy) and `ASSISTANT_MODEL` (default `gemini-3.8-flash`).

## Data model

```prisma
model AssistantConversation { id, ownerId, title ("New chat"), createdAt, updatedAt }
model AssistantMessage      { id, conversationId, role (USER | MODEL), content, parts Json?, createdAt }
model AssistantAction       { id, conversationId, ownerId, tool, args Json, summary,
                              targetType, targetId, status, result Json?, createdAt, decidedAt? }
model AssistantUsage        { userId, day (date), count }   // @@id([userId, day])

enum AssistantActionStatus { PENDING RUNNING CONFIRMED CANCELLED FAILED }
```

- `parts` keeps Gemini's own parts, function calls included, so later turns replay them unchanged.
- `AssistantUsage` holds the daily count apart from the messages, so deleting a chat doesn't give messages back. Each message is reserved in one statement, so two sends at once can't both take the last one.
- An action is `RUNNING` while its write runs. It never runs again from that state, because the write may already have happened.

Migrations: `20261130100000_assistant_chat`, `20261130100100_assistant_actions`, `20261130120223_assistant_usage_and_running`.

## Folder structure

```
apps/api/src/modules/
  assistant/      controller (SSE), service, repository, Gemini agent loop, prompt, DTOs, entities
  agent-tools/    the shared function list: MCP, read, write and ui tools
  mcp/            registers MCP tools from the shared list
apps/web/
  components/assistant/assistant-drawer.tsx   the Noto button and drawer
  hooks/use-assistant.ts                      chats, the streamed reply, cards and pointing
  lib/assistant/                              page context and the controls Noto can point at
  src/lib/api/assistant-stream.ts             reads the SSE stream
```

## Trade-offs

- **A drawer, not an `/assistant` page.** The final design puts Noto on every page so it can see where the student is. US-44's "Open full chat" isn't built, because there's no page to open.
- **Our own Gemini client, not `LlmService`.** Noto needs function calling and its own key and model, whatever the summary provider is.
- **Nothing changes without a click.** Gemini can only propose a write. This is the main defence against instructions hidden in a post, and it costs the student one click.
- **Only ids from the page.** Noto gets the route and a post or course id, never what is on the screen. Nothing is sent from `/chat`, whose messages are end-to-end encrypted.
- **No web search.** Noto answers from Unishare's own notes, courses and exams. Web search would cost more per answer and bring outside content into replies, and the stories don't ask for it.
- **A 50-message daily limit per student.** It keeps the Gemini bill predictable while there is no paid plan.
- **Nav controls found by a mark, not by address.** The sidebar and the phone nav put `data-nav-item` on their links, and Noto points at those. An exam chip or the logo can link to the same page and come first, so matching by address rang the wrong thing. Share a note and the search box use what the page already has: the link and the placeholder.
- **Gemini hears about unfinished actions on every turn.** Cards still waiting and actions whose outcome is unknown are listed in each message's update. Without that, it once said a waiting comment had been posted.

## Step-by-step implementation plan

1. Conversations, messages and the streamed reply, with the daily limit and the off switch (US-41).
2. Move the MCP tools into one shared list and add the read functions (US-42).
3. Pending actions with confirm and cancel, and the audit log (US-43).
4. The Noto drawer, the page context and `point_at` (US-44).
5. Review fixes: the usage table, the `RUNNING` status, requests that finish after the student switches chats, and the phone layout.
6. A full pass in the browser at desktop and phone width, fixing what it found.
