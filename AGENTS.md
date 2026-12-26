# Project guidelines

Bun/Turborepo monorepo with a TanStack Start frontend, a NestJS 12 backend, and shared configuration packages. Before changing an app, read its guide:

- [apps/frontend/AGENTS.md](./apps/frontend/AGENTS.md): routing, server rendering, API access, and UI rules.
- [apps/backend/AGENTS.md](./apps/backend/AGENTS.md): layers, authentication, responses, errors, and configuration.

`packages/oxlint-config` and `packages/typescript-config` hold the shared lint and TypeScript settings.

## Commands

Run these from the repository root. Use `bun` and `bunx`; `npm` and `npx` are rejected here.

| Task                             | Command                                                               |
| -------------------------------- | --------------------------------------------------------------------- |
| Install dependencies             | `bun install`                                                         |
| Create the `.env` files          | `bun run setup-env`                                                   |
| Generate the Prisma client       | `bun run --cwd apps/backend db:generate`                              |
| Start both apps                  | `bun run dev`                                                         |
| Fix lint problems and formatting | `bun run lint:fix`                                                    |
| Run every check                  | `bunx turbo run lint format:check check-types test build --ui=stream` |
| Run backend e2e tests            | `bun run --cwd apps/backend test:e2e`                                 |

The Prisma client is not committed. Generate it after a fresh install and after every change to `schema.prisma`; type checks, tests, and builds need it.

The e2e tests need a running Postgres and Versity S3 Gateway, such as the development services in the root `README.md`. They use their own `<BACKEND_DB_NAME>_test` database and `<BACKEND_S3_BUCKET>-test` bucket, so development data is safe.

## Principal engineering

Check what the system actually does rather than recalling a pattern for it. Ground every decision in the real code and data, fail loud, keep one home per fact, and never claim done without the verification that proves it.

## Protect data

**Laundy critical paths**

Read [product context](PRODUCT.md), [requirements](docs/PRD.md), [architecture](ARCHITECTURE.md), [data model](docs/DATA_MODEL.md) and [release gates](docs/IMPLEMENTATION_PLAN.md). Treat proposals as pending until approved. Require independent checks of success, failure and recovery for affected paths.

- Enforce provider, shop, role and device boundaries. Test expired sessions, revocation, the 12-hour offline limit and cross-shop denial.
- Preserve ticket identity, price snapshots and integer rupiah totals through edits, rate changes and offline intake.
- Verify one full payment and one eligible pickup per ticket across concurrent requests, retries and lost responses. Block unsafe handovers, disputed tickets and missing authority. Never infer release from a timeout.
- Test durable offline saves, authenticated peer exchange, replay, conflicts and reconnect without lost or duplicate effects. Verify the five-second foreground target and two-minute stale warning separately.
- Protect audit history and customer data during migration, backup and recovery. Verify restore and reconciliation before resuming counter operations.

### Data safeguards

- Check that the signed-in user is authorized for the record, shop and operation before returning or changing it.
- Never edit a migration that has been applied. Add a new one.
- Ask before deleting or resetting data, and look at what it holds first. That includes `prisma migrate reset` and `docker compose down -v`.
- Never print or commit secrets, and never overwrite changes you didn't make.

## Before you finish

1. Run `bun run lint:fix`. It also adds the blank lines and braces the lint rules require.
2. Run every check with the command above, plus the e2e tests if the backend changed.
3. Follow the `verifying-before-done` skill: run the change where it's used, not only its tests.
4. Commit new migrations. Never edit generated files: `apps/backend/src/generated` and `apps/frontend/src/routeTree.gen.ts`.

## Code rules for both apps

- Avoid `any`. Use `unknown` and narrow it.
- Use `type` for data and component props, and `interface` for contracts that a class implements.
- Use named exports. Default exports are only for files whose tool requires one, such as `vite.config.ts`.
- Read a neighbouring file first and follow its names, structure, and import style.
