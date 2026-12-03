# External Integrations

**Analysis Date:** 2025-02-13

## APIs & External Services

**AI Services:**
- Groq - Used for fast AI summarization of posts.
  - SDK: `groq-sdk`
  - Auth: `AI_SUMMARY_API_KEY`
- Google Gemini - Alternative AI provider for post summarization.
  - SDK: `@google/generative-ai`
  - Auth: `AI_SUMMARY_API_KEY`
- Ollama - Self-hosted AI provider option.
  - Auth: `AI_SUMMARY_ENDPOINT` (Local/Self-hosted)

**Analytics:**
- Custom Analytics Service - Track user interactions and site visits.
  - Implementation: `apps/web/app/layout.tsx` (Script injection)
  - Endpoint: `https://analytics.psstee.dev/script.js`

## Data Storage

**Databases:**
- PostgreSQL 17 - Primary data storage.
  - Connection: `DATABASE_URL`
  - Client: Prisma ORM (`@prisma/client`)

**File Storage:**
- S3-Compatible Storage - Used for storing uploaded files (e.g., lecture notes, past papers).
  - Providers Supported: Cloudflare R2, MinIO, AWS S3.
  - SDK: `@aws-sdk/client-s3`
  - Auth: `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`

**Caching:**
- None detected - Prisma and TanStack Query handle data caching.

## Authentication & Identity

**Auth Provider:**
- Better Auth - Integrated authentication solution.
  - Implementation: `apps/api/src/auth/auth.config.ts`, `apps/web/contexts/auth-context.tsx`
  - Social Providers: Google (`GOOGLE_CLIENT_ID`), Microsoft (`MICROSOFT_CLIENT_ID`)

## Monitoring & Observability

**Error Tracking:**
- None detected.

**Logs:**
- NestJS Logger - API logs in development and production.
- Custom Logger Middleware - Request/Response logging in NestJS (`apps/api/src/common/middleware/logger.middleware.ts`).

## CI/CD & Deployment

**Hosting:**
- Dockerized deployment (Self-hosted or Cloud platform).
- `docker-compose.yml` optimized for Oracle Cloud instances.

**CI Pipeline:**
- GitHub Actions - CI/CD workflow defined in `.github/workflows/`.
  - `ci.yml`: install, Prisma and API client codegen (a shared local action), then three
    parallel jobs: Lint & Build, API tests (Jest) and Web tests (Vitest).
  - `docker.yml`: build and push images on `dev` and `main`, then write the tags to infra.
  - `release.yml`: after a `main` build, semantic-release tags `vX.Y.Z` and tags the images.

## Environment Configuration

**Required env vars** (outside tests; `apps/api/src/config/env.schema.ts` is the source):
- `DATABASE_URL`
- `UNIAUTH_ISSUER`, `UNIAUTH_CLIENT_ID`, `UNIAUTH_CLIENT_SECRET` (sign-in through uniauth)
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL`
- `BETTER_AUTH_SECRET` in production

**Secrets location:**
- `.env` locally. Deployed: sealed secrets in the infra repo (`unishare-chart/templates/`).

## Webhooks & Callbacks

**Incoming:**
- Better Auth callbacks: `/api/auth/callback/[provider]`
- OAuth redirects: Handle responses from Google and Microsoft.

**Outgoing:**
- AI API calls: Summarization requests to Groq or Gemini.

---

*Integration audit: 2025-02-13*
