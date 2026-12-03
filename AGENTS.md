<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Unishare agent guide

Unishare is a study-sharing platform for university students: posts with files, courses, exams,
chat, collaborative canvas boards, AI chat and quizzes over a post, slide decks, and Noto (the
assistant). This file applies to every agent (Codex, Copilot, Cursor, Claude Code, Kiro, Gemini).
App-specific rules live in `apps/api/AGENTS.md` and `apps/web/AGENTS.md`; read the one for the
app you touch.

## Layout

| Path                                  | What                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `apps/api`                            | NestJS 11 API: Prisma 7 on Postgres (pgvector), Redis, Socket.IO, Yjs collab, Better Auth |
| `apps/web`                            | Next.js 16 / React 19 web: TanStack Query via orval, Zustand, Tailwind 4, shadcn/ui       |
| `packages/config`                     | `@unishare/config`: input limits shared by web and API (see Configuration)                |
| `packages/types`, `packages/tsconfig` | Shared types and base tsconfigs                                                           |
| `.planning/codebase/`                 | Architecture, stack, conventions, testing notes                                           |
| `docs/`                               | Guides (`api-codegen.md`, `zustand.md`, ...) and per-feature `docs/{feature}/planning.md` |

Sign-in is delegated to **uniauth** (`unishare-oss/uniAuth`), the shared OAuth/OIDC provider.
Deployment lives in **infra** (`unishare-oss/infra`, Helm chart `unishare-chart/`, Argo CD).

## Before you start

- Read `.planning/codebase/` and, for a feature, its `docs/{feature}/planning.md`. The
  `.planning/phases/` files are history; read the one for the area you touch, not all of them.
- Use the product's names for pages and concepts from `docs/glossary.md` in code, UI text and
  messages.
- For a new feature or a change spanning several files: write or update
  `docs/{feature}/planning.md` (overview, API design, data model, folders, trade-offs, steps),
  show the plan, and wait for approval before writing code.
- Ask before committing, pushing, or opening a PR unless the user already said to.

## Setup and commands

- pnpm 10 and Node 24 (CI's version). `.npmrc` pulls a package from GitHub Packages, so set
  `NODE_AUTH_TOKEN` first (e.g. `export NODE_AUTH_TOKEN=$(gh auth token)`).
- `pnpm install`, then generate the gitignored clients: `pnpm --filter api db:generate` and
  `pnpm --filter web api:generate`.
- Env files: copy `apps/api/.env.example` and `apps/web/.env.example`. `docker compose up -d`
  starts Postgres (pgvector) and Redis with the credentials the examples expect. Sign-in needs a
  local uniauth on `:3002`.
- `pnpm dev` runs both apps: web on `:3000`, API on `:3001`, Swagger at `:3001/docs`.

| Task                   | Command                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Lint (what CI runs)    | `pnpm lint`                                                                                |
| Build (what CI runs)   | `pnpm build`                                                                               |
| API tests              | `pnpm --filter api test` (Jest)                                                            |
| Web tests              | `pnpm --filter web test` (Vitest)                                                          |
| New migration          | `cd apps/api && pnpm db:migrate --name <what_changed>`                                     |
| Sync API spec into web | API running, then `pnpm api:sync` (writes `apps/web/openapi.json`, regenerates the client) |

CI (`.github/workflows/ci.yml`) runs three jobs on every PR: Lint & Build, API tests and Web
tests. Run the tests for what you changed before you push, so CI is a check and not the first
run, and say which ones you ran. A failing test is yours to fix, not to skip; the suites pass
on `dev`.

## Git and PR flow

- Branch from `dev`: `feat/...`, `fix/...`, `refactor/...`, `docs/...`, `revert/...`. PRs target
  `dev`. Only release PRs target `main`.
- Conventional Commits, enforced by commitlint on commit: `type(scope): subject`, scope `api` or
  `web` when the change is in one app. Body lines at most 100 characters.
- One concern per commit, with its tests and docs. Say what changed and why in plain sentences.
- lint-staged runs Prettier on staged files. Prettier: no semicolons, single quotes, trailing
  commas, width 100.
- CodeRabbit reviews every PR. Fix or answer each thread; resolve the ones you fixed.
- PRs usually merge with a merge commit, which keeps the branch's commits, so make each one
  stand on its own.
- Dependabot groups can carry major upgrades the PR body does not list. Diff every
  `package.json` for major bumps before merging one, and run the tests.

## Release and deploy

- Every push to `dev` or `main` builds images (`docker.yml`) and writes their tags into infra:
  `dev` deploys to the dev namespace, `main` to production. Argo CD syncs within minutes.
- Release = a PR from `dev` to `main` titled `chore(release): <summary>`, listing each PR, its
  migrations, and what was checked on dev. After it merges, `release.yml` runs semantic-release,
  tags `vX.Y.Z`, and tags the images with the version.
- Migrations run in production as an Argo PreSync job (`prisma migrate deploy`) before the new
  pods start. Keep them additive (new tables, nullable or defaulted columns); a destructive change
  needs its own release with a backfill plan.
- Infra changes (env, secrets, alerts, resources) are PRs to `unishare-oss/infra`, not this repo.

## Configuration

Where a setting lives depends on what it is. Do not hardcode a value that already has a home here.

### Environment (per deployment)

- Every variable the API reads is declared in `apps/api/src/config/env.schema.ts` and checked at
  startup; a bad or missing value stops the API with the key names (never the values). Add new
  keys there and document them in `apps/api/.env.example` (a spec fails otherwise).
- Deployed values are set in infra (`unishare-chart/`): secrets in the sealed secrets, plain
  values under `env:` in `templates/api.yaml` with values in `values.yaml` (dev overrides in
  `unishare-values-dev.yaml`). Merging to infra `main` deploys.
- The web's `NEXT_PUBLIC_*` values are baked in at build time, once per environment. Anything
  that should change without a rebuild belongs in `GET /api/config`.

### Feature flags and `GET /api/config`

- Flags are defined in `apps/api/src/config/features.ts`: each has an env variable, a default
  and a `public` marker. Unset means the default.
- Check a flag on the server with `FeaturesService.isEnabled` or `@RequireFeature`.
- `GET /api/config` (`app-config.controller.ts`) returns the `public` flags. The web reads them
  with `useFeatures()` from `@/hooks/use-features` and hides what is off.
- Adding a public flag: add it to `features.ts`, add the property to `PublicFeaturesDto`,
  document the variable in `.env.example`, then regenerate the spec and client.

### Shared input limits (`@unishare/config`)

- `packages/config/src/index.ts` holds the length, count and size limits both apps enforce
  (`POST_LIMITS`, `DECK_LIMITS`, ...). The API's validators are the rule; web forms use the same
  numbers so they refuse what the server would.
- API: use them in DTO validators, e.g. `@MaxLength(CHAT_LIMITS.groupNameMax)`. Web: import the
  same constant in the form.
- In the web, count and cut text with `charCount` and `clampChars` from `@/lib/text-limit`, not
  `.length`, `.slice()` or `maxLength`. class-validator counts code points, so an emoji is one
  character on the server and two UTF-16 units in the browser.
- Changing or adding a limit: edit `index.ts`, point the validator at it, and add a row to
  `apps/api/src/common/shared-limits.spec.ts`, which fails if a DTO hardcodes a different number.
  Regenerate the spec when a DTO's limits change.
- Keep the package to one file of plain `as const` objects with no relative imports: the API
  loads it from source as ESM. It is compiled into both apps, so changes ship with a release.

## Rules that span both apps

- The API contract flows one way: API DTOs and entities, then `apps/web/openapi.json`, then the
  generated client in `apps/web/src/lib/api/generated/`. Never edit generated files
  (`src/lib/api/generated/`, `apps/api/src/generated/`); change the source and regenerate.
- Commit `apps/web/openapi.json` together with the API change that altered it.
- Never log or print secrets, tokens, or env values. Error messages name keys, not values.
- Content is scoped to the viewer's university; admins see everything. New queries over posts,
  courses or files must apply the same scope (see `apps/api/AGENTS.md`).
