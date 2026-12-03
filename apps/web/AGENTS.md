<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Web agent guide (`apps/web`)

Next.js 16 (App Router) with React 19, TanStack Query through an orval-generated client,
Zustand, Tailwind 4 and shadcn/ui. Read the root `AGENTS.md` first. Next.js 16 differs from
older versions: check `node_modules/next/dist/docs/` (see the block above) before using an API
you remember from Next 13-15. For example, request middleware is `proxy.ts`, not `middleware.ts`.

## Where things go

| Path                          | What                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `app/(app)/`                  | The app shell. `(protected)/` is members only (`AuthGuard`; guests keep `/boards` and `/profile`) |
| `app/(auth)/`, `app/auth/`    | Sign-in flow (uniauth)                                                                            |
| `components/<feature>/`       | Feature components; `components/ui/` is shadcn/ui (add with the shadcn CLI)                       |
| `hooks/use-*.ts`              | Data and behaviour hooks, usually wrapping generated queries                                      |
| `lib/`                        | Pure helpers, per feature (`lib/posts/`, `lib/decks/`, ...)                                       |
| `contexts/`, `src/providers/` | Auth, chat socket, collab, crypto contexts; query provider                                        |
| `src/lib/api/`                | `fetcher.ts` (`customFetch`) and the generated client in `generated/`                             |
| `proxy.ts`                    | Redirects signed-out visitors away from non-public paths                                          |

New files use kebab-case (`post-card.tsx`), components are named exports in PascalCase.

## Talking to the API

- Use the generated hooks in `src/lib/api/generated/<tag>/<tag>.ts`, named after the controller
  method (`usePostsControllerCreate`). Never call `fetch` for an API route, and never edit the
  generated files.
- `customFetch` unwraps the API's envelope to `{ data, message }`; read the payload with
  `select: (res) => res.data`.
- The client is generated from `openapi.json`. When the API changes, run `pnpm api:sync` from the
  root (API running) and commit `openapi.json` with the change. Details: `docs/api-codegen.md`.
- Invalidate the affected queries after a mutation instead of patching cache by hand, unless the
  UI needs an optimistic update.

## State

- Server data lives in TanStack Query. Zustand (`lib/store.ts`, see `docs/zustand.md`) is for
  client-only UI state. Do not copy query data into a store.

## Config and limits

- Feature flags: `useFeatures()` from `@/hooks/use-features`; hide what is off. Flags come from
  `GET /api/config` at runtime; `NEXT_PUBLIC_*` is baked in at build time, so it is only for
  values that never change between deploys of the same environment.
- Input limits: import from `@unishare/config`, and count or cut text with `charCount` and
  `clampChars` from `@/lib/text-limit`, never `.length`, `.slice()` or a `maxLength` attribute.

## UI

- Feedback goes through `toast` from `sonner`. Error text says what happened and what to do.
- Use the design tokens in `app/globals.css` (`--brand`, `--ink`, `--surface`, ...) through
  Tailwind classes, not raw hex colours. `app/design-tokens.test.ts` pins the token values and
  `app/old-style.test.ts` fails on the retired palette.
- Check layouts at phone width as well as desktop; the app has a mobile nav and many screens
  are used on phones.

## Tests

- `pnpm test` (Vitest, jsdom). Tests sit next to the code as `*.test.ts(x)`.
- On Node 25 or newer, Vitest needs a localStorage file:
  `NODE_OPTIONS=--localstorage-file=/tmp/vitest-ls.db pnpm test`.
- Mock hooks at the module boundary (`vi.mock('@/hooks/use-features', ...)`), as existing tests do.
- CI runs the whole suite (the "Web tests" job) and `pnpm build`, which type-checks. Run the
  tests for what you changed, and the build, before you push.
