# Unishare

A study-sharing platform where university students share notes, prepare for exams and help
classmates inside their own university. Open source, and built so any university can run it.

Live at [share.psstee.me](https://share.psstee.me).

## Features

- **Posts**: notes, old exams and other files (PDF, Office and OpenDocument files, images,
  archives), links and text posts, each filed under a course and module. Files linked from other
  sites are copied into Unishare, so a post keeps working when the link dies. PDF and Word files
  open in a Reading view.
- **Feed and Today**: the student's university feed, filtered by department, course and type,
  with trending, tags and search. Today shows upcoming exams above the feed.
- **Courses and exams**: departments, courses and modules; exam timetables imported by
  moderators; a calendar, and reminders two weeks and two days before each exam.
- **AI study help**: chat with a post, suggested questions and practice quizzes, grounded in the
  post's files. Slide decks generated from a prompt.
- **Noto, the assistant**: answers questions about the student's courses and posts, and can
  carry out actions in the app after the student confirms.
- **Together**: comments with mentions, reactions, saved posts and reading lists, follows,
  live notifications, direct and group chat, and collaborative canvas boards.
- **Moderation and admin**: reports, site notices, an audit log, analytics, and faculty,
  department and course management. Universities come from uniauth.
- **MCP**: an MCP endpoint with OAuth sign-in, so AI assistants can read and post on a student's
  behalf within the scopes they grant.

## Stack

| Layer    | Technology                                                                                  |
| -------- | ------------------------------------------------------------------------------------------- |
| Web      | Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui                                |
| Data     | TanStack Query 5 through an [Orval](https://orval.dev) client, Zustand                      |
| API      | NestJS 11, Prisma 7, PostgreSQL with pgvector, Redis                                        |
| Realtime | Socket.IO, Yjs (canvas boards)                                                              |
| Auth     | Better Auth, with sign-in through [uniauth](https://github.com/unishare-oss/uniAuth) (OIDC) |
| Storage  | Any S3-compatible store (Garage, R2, MinIO, S3)                                             |
| AI       | Gemini, Groq or Ollama for chat; Ollama for embeddings; Presenton for decks                 |
| Monorepo | pnpm workspaces, Turborepo                                                                  |

## Getting started

You need Node.js 24, pnpm 10, Docker, an S3-compatible bucket, and a local
[uniauth](https://github.com/unishare-oss/uniAuth) for sign-in (it runs on `:3002`).

```bash
# 1. Postgres (with pgvector) and Redis
docker compose up -d

# 2. Dependencies. .npmrc reads one package from GitHub Packages.
export NODE_AUTH_TOKEN=$(gh auth token)
pnpm install

# 3. Environment. Fill in the uniauth client and the S3 bucket; each key is explained inline.
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 4. Generated clients (both are gitignored)
pnpm --filter api db:generate
pnpm --filter web api:generate

# 5. Database
cd apps/api && pnpm prisma migrate dev && pnpm prisma db seed && cd ../..

# 6. Run
pnpm dev
```

The web runs at `http://localhost:3000`, the API at `http://localhost:3001`, and its Swagger
docs at `http://localhost:3001/docs`. The API checks its environment at startup and lists any
key that is missing or malformed.

## Repository

```
apps/api           NestJS API (modules in src/modules/, Prisma schema in prisma/)
apps/web           Next.js web app
packages/config    @unishare/config: input limits shared by the web and the API
packages/types     shared TypeScript types
docs/              guides, per-feature plans, roadmap and glossary
```

How the code is organised, the conventions, and the configuration (environment, feature flags,
shared limits) are described in [`AGENTS.md`](./AGENTS.md) and the `AGENTS.md` in each app.
They are written for coding agents and read just as well for people.

## Deployment

Unishare runs on Kubernetes, deployed by Argo CD from
[unishare-oss/infra](https://github.com/unishare-oss/infra). A push to `dev` deploys the dev
environment; a release PR from `dev` to `main` deploys production and publishes a versioned
release. Images are built by `.github/workflows/docker.yml`.

## Contributing

Read [`CONTRIBUTING.md`](./CONTRIBUTING.md). Ideas and plans live in
[`docs/ideas.md`](./docs/ideas.md) and [`docs/roadmap.md`](./docs/roadmap.md).

## License

[MIT](./LICENSE)
