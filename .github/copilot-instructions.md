# Monorepo Agent Guide

This repository is a monorepo with separate frontend and backend apps.

## Planning & Context

- **Always** read all files in `.planning/**` before starting any task to understand the current phase, roadmap, and project state.

## Implementation Workflow

- Whenever asked to implement a feature, fix, or change:
  1. First, provide a plan and list the names of all files that will be modified or added.
  2. **Wait for explicit permission** before writing to any files.
  3. After the approved changes are implemented, report back with a summary of the modifications.

## Source Control

- After completing implementation and reporting back, **always ask for permission** before staging or committing changes to GitHub.

## Shared Rules

- Use `pnpm` for workspace commands.
- Treat generated code as read-only unless the task is specifically about generation.
- Keep frontend and backend boundaries clean.
- Prefer app-local guidance over duplicating detailed rules here.

## Configuration

Where a setting lives depends on what it is. Do not hardcode a value that already has a home here.

### Environment (per deployment)

- Every variable the API reads is declared in `apps/api/src/config/env.schema.ts` and checked at
  startup; a bad or missing value stops the API with the key names (never the values). Add new
  keys there and document them in `apps/api/.env.example` (a spec fails otherwise).
- Deployed values are set in the infra repo (`unishare-oss/infra`, `unishare-chart/`): secrets in
  the sealed secrets, plain values under `env:` in `templates/api.yaml` with values in
  `values.yaml` (dev overrides in `unishare-values-dev.yaml`). Merging to infra `main` deploys.

### Feature flags and `GET /api/config`

- Flags are defined in `apps/api/src/config/features.ts`: each has an env variable, a default
  and a `public` marker. Unset means the default.
- Check a flag on the server with `FeaturesService.isEnabled` or `@RequireFeature`.
- `GET /api/config` (`app-config.controller.ts`) returns the `public` flags. The web reads them
  with `useFeatures()` from `@/hooks/use-features` and hides what is off. Never use
  `NEXT_PUBLIC_*` for per-environment settings: the same web image runs in dev and prod.
- Adding a public flag: add it to `features.ts`, add the property to `PublicFeaturesDto`,
  document the variable in `.env.example`, then regenerate `apps/web/openapi.json` and the client
  (`pnpm --filter web api:generate`).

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
  Regenerate the OpenAPI spec when a DTO's limits change.
- Keep the package to one file of plain `as const` objects with no relative imports: the API
  loads it from source as ESM. It is compiled into both apps, so changes ship with a release.

# Implementation Process

When asked to implement features or make changes:

## Phase 1: Planning

1. **Create/Update planning doc** - Create or update `docs/{feature-name}/planning.md` using these required sections:
   - Feature overview
   - API design
   - Data model
   - Folder structure
   - Trade-offs
   - Step-by-step implementation plan
2. **Show plan summary** - Present the plan to user
3. **Ask for approval** - Wait for confirmation before proceeding

## Phase 2: Step-by-Step Execution

For each step in the plan:

1. **Execute step** - Make the code changes for one task
2. **Show changes** - Display what files were modified and what changed
3. **Ask permission** - "Continue to next step?"
4. **Ask about commit** - "Commit these changes?"
   - If **Yes**: Create atomic commit with descriptive message
   - If **No**: Stage changes but don't commit, continue to next step

## Phase 3: Completion

1. **Report summary**:
   - All files changed
   - What was implemented
   - Test results (if applicable)
   - Any issues or considerations
2. **Suggest next steps** - Testing, documentation, or related features

## Agent Instructions

Agents reading this file should:

- Always load and follow the plan from `docs/{feature-name}/planning.md`
- Never skip the permission step between tasks
- Provide clear diffs or summaries of changes made
- Respect the commit preference for each step
- Stop immediately if user says "stop" or "pause"

## Common Commands

```bash
pnpm --filter web dev
pnpm --filter api dev
pnpm --filter web api:generate
```
