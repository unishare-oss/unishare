# Contributing to Unishare

Thanks for your interest in contributing! This guide will help you get started.

## Prerequisites

- Node.js 24 and pnpm 10
- Docker, for the local Postgres (with pgvector) and Redis
- A GitHub token with `read:packages` (`.npmrc` reads one package from GitHub Packages)
- A local [uniauth](https://github.com/unishare-oss/uniAuth) on `:3002` for sign-in, and an
  S3-compatible bucket for uploads

## Setup

1. Fork and clone the repository
2. Start Postgres and Redis. They match the defaults in `apps/api/.env.example`:

   ```bash
   docker compose up -d
   ```

3. Install dependencies:

   ```bash
   export NODE_AUTH_TOKEN=$(gh auth token)
   pnpm install
   ```

4. Copy the environment files and fill in your values (uniauth client, S3 bucket). The API
   checks them at startup and names any key that is missing or malformed:

   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```

5. Generate the Prisma client and the frontend API client.
   Both are gitignored, so a fresh clone needs this step:

   ```bash
   pnpm --filter api db:generate
   pnpm --filter web api:generate
   ```

6. Run database migrations and seed:

   ```bash
   cd apps/api
   pnpm prisma migrate dev
   pnpm prisma db seed
   ```

7. Start the development servers:

   ```bash
   pnpm dev
   ```

Frontend runs at `http://localhost:3000`, backend at `http://localhost:3001`.
Swagger API docs are available at `http://localhost:3001/docs`.

## Project Structure

```
unishare/
├── apps/
│   ├── api/        # NestJS backend (modules, Prisma, Swagger)
│   └── web/        # Next.js frontend (App Router, TanStack Query, Orval)
├── packages/
│   ├── config/     # @unishare/config: input limits shared by web and API
│   ├── types/      # Shared TypeScript types
│   └── tsconfig/   # Base TypeScript configs
└── docs/           # Guides, feature plans, roadmap, glossary
```

Conventions, configuration and the release flow are in [`AGENTS.md`](./AGENTS.md) and the
`AGENTS.md` of each app.

## API Client Codegen

The frontend uses [Orval](https://orval.dev) to generate typed API hooks from the backend's Swagger spec.
After changing any backend endpoint, regenerate the client:

```bash
# Make sure the API dev server is running first
pnpm api:sync
```

Never edit files inside `apps/web/src/lib/api/generated/` by hand.

## Commit Convention

This project uses [Conventional Commits](https://www.conventionalcommits.org/).
Commit messages are enforced via commitlint on every commit.

| Prefix      | Use for                                    |
| ----------- | ------------------------------------------ |
| `feat:`     | New features                               |
| `fix:`      | Bug fixes                                  |
| `chore:`    | Tooling, config, dependencies              |
| `docs:`     | Documentation changes                      |
| `refactor:` | Code restructuring without behavior change |
| `test:`     | Adding or updating tests                   |

## Branch Naming

| Pattern            | Use for                       |
| ------------------ | ----------------------------- |
| `feat/short-name`  | New features                  |
| `fix/short-name`   | Bug fixes                     |
| `chore/short-name` | Tooling, config, dependencies |
| `docs/short-name`  | Documentation changes         |

For larger features, create sub-branches off the parent feature branch rather than off `dev`:

```
dev
└── feat/auth
    ├── feat/auth/microsoft
    └── feat/auth/google
```

## Submitting a PR

1. Create a branch from `dev` (or from a parent feature branch for sub-tasks)
2. Make your changes, with tests next to the code they cover
3. Run `pnpm lint`, `pnpm build` and the tests for the app you changed
   (`pnpm --filter api test`, `pnpm --filter web test`). CI lints and builds but does not run
   tests.
4. Open a pull request against `dev` with a clear description, and fill in the PR template
5. Address CodeRabbit's review comments

`main` is production. It only receives release PRs from `dev`.

## Reporting Issues

Use the GitHub issue templates for bug reports and feature requests.
Please search existing issues before opening a new one.
