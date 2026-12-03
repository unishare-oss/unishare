# API agent guide (`apps/api`)

NestJS 11 on Node, Prisma 7 (Postgres with pgvector), Redis, Socket.IO, Yjs, Better Auth with
uniauth as the OAuth provider. Read the root `AGENTS.md` first.

## Module layout

Each feature is a module in `src/modules/<feature>/`:

```
<feature>.module.ts
<feature>.controller.ts     routes only: decorators, params, call the service
<feature>.service.ts        logic and Prisma queries
dto/                        request bodies, validated with class-validator
entities/                   response shapes, annotated with @ApiProperty
*.spec.ts                   unit tests next to the code they test
```

Cross-cutting code lives in `src/common/` (guards, decorators, interceptors, filters, cron lock),
`src/auth/` (Better Auth and uniauth sign-in) and `src/config/` (env schema, feature flags).
Import with the `@/` alias (`@/common/...`), not long relative paths.

## Controllers

- Every handler gets `@ApiOkResponse({ type: ... })` (or `@ApiCreatedResponse`) and
  `@ResponseMessage('... successfully')`. Without the response type, orval generates
  `data: void` for the web. `ResponseInterceptor` wraps results as
  `{ success, message, data }`; `HttpExceptionFilter` shapes errors.
- Throw Nest exceptions (`NotFoundException`, `ForbiddenException`, ...) with a message a student
  can act on. Answer 401 when the user must sign in again, 503 only when a dependency is down;
  5xx responses page the on-call through `UnishareApiHighErrorRate`.
- Tag the controller with `@ApiTags('<feature>')`; the tag becomes the web's generated folder.

## Auth and access (global guards, in this order)

1. `SharedTermsGuard` extends Better Auth's `AuthGuard`: **every route needs a session** unless
   it is marked `@OptionalAuth()` (session if present) or `@AllowAnonymous()` (no session).
   `src/auth/session-required.spec.ts` lists the content controllers that must stay closed.
2. `GuestReadOnlyGuard`: on a controller marked `@GuestReadOnly()`, guests may only read.
3. `GlobalThrottlerGuard`: a per-visitor limit on every route (`RATE_LIMIT_PER_MINUTE`).
   `@ThrottleBucket('<name>')` makes handlers share one allowance (e.g. AI endpoints sharing a
   provider budget). `/mcp` has its own per-account limit.

- Admin routes: `@Roles(['ADMIN'])`, under an `admin/...` path with `@ApiTags('admin')`.
- Read the user with `@Session() session: UserSession` (from `@/auth/auth.config`).
- **University scope**: students see their own university's content, admins see all. Take
  `@UniversityScopeParam() scope` and filter with `universityScope` from
  `@/common/university-scope`. Any new query over posts, courses or files must apply it.
- Moderation actions on other people's content go in the audit log through `AuditService`.
- MCP tools check OAuth scopes with `@RequireScope`.

## Database (Prisma)

- Schema: `prisma/schema.prisma`. The client is generated into `src/generated/prisma`
  (gitignored; `pnpm db:generate`). Import types from `@/generated/prisma/client`.
- Change the schema, then `pnpm db:migrate --name <what_changed>` and commit the migration
  folder with the code that needs it. Never edit a migration that has reached `dev`.
- Production runs `prisma migrate deploy` before new pods start, so the old code briefly runs on
  the new schema: keep migrations additive. Renames and drops need a separate, later release.

## Background work and multiple pods

- Production runs 2 API replicas. A `@Cron` handler fires in every pod, so wrap the job in
  `runWithCronLock` from `@/common/run-with-cron-lock`.
- Anything shared between pods (cache, live events, rate counters) goes through Redis, never an
  in-process map. Live notifications use Redis pub/sub.

## Config and flags

See the root `AGENTS.md`. In short: new env keys go in `src/config/env.schema.ts` and
`.env.example`; flags in `src/config/features.ts`, checked with `FeaturesService.isEnabled` or
`@RequireFeature`; input limits from `@unishare/config`, never a literal in a DTO.

## After changing a DTO, entity or route

Regenerate the web's spec and client so the web compiles against the change: run the API, then
`pnpm api:sync` from the repo root. Commit `apps/web/openapi.json` with the API change.

## Tests

- `pnpm test` (Jest with `--experimental-vm-modules`, already in the script). Run one file with
  `pnpm test -- <path>`.
- e2e specs in `test/` need a database: `pnpm test:e2e`.
- CI runs the whole suite (the "API tests" job), with no database or Redis: specs mock both.
  Run the specs for what you changed before you push. The suite passes on `dev`, so a failure
  is yours.
- Use `Logger` from `@nestjs/common` with the class name as context, not `console`.
