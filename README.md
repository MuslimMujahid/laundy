# Laundy

![Laundy on a computer and a phone: the list of orders, an order that can be handed over, and the form for a new ticket](docs/images/banner.png)

Laundy runs the counter of a laundry shop in a browser: orders, a printed nota with a paper for the bag, service progress, payments, pickups, WhatsApp messages to customers, and an overview and reports for the owner. An owner can also make promos, and turn on fetching laundry from customers and bringing it back. An Android app that works without internet is planned.

**Not used in a real shop yet.** Everything so far was tested with made-up shops and customers. [Decisions before real use](docs/STAGE_1_EVIDENCE.md#decisions-before-real-use) lists what has to be settled first, such as hosting, backups and how long to keep customer data.

Based on [the Bun monorepo template](https://github.com/MuslimMujahid/tanstack-start-nestjs-monorepo-boilerplate/tree/1d72bbbbb87adfa9241f2d0d7bf428c72d605321).

[Product](PRODUCT.md) · [Requirements](docs/PRD.md) · [Architecture](ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md) · [Implementation plan](docs/IMPLEMENTATION_PLAN.md)

## What's included

- `apps/frontend` — TanStack Start application using Vite, Tailwind CSS 4, shadcn/ui, TanStack Query, and TanStack Form.
- `apps/backend` — NestJS 12 application.
- `packages/oxlint-config` — shared oxlint configuration.
- `packages/typescript-config` — shared TypeScript configuration.

## Prerequisites

- [Bun](https://bun.sh/) 1.3 or newer
- [Node.js](https://nodejs.org/) 22.22.3 or newer

## Getting started

Install all workspace dependencies from the repository root:

```sh
bun install
```

## Environment variables

The monorepo uses one shared root `.env` as the single source of truth. Set it up before starting the applications:

```sh
bun run setup-env
```

This is an alias for `node scripts/setup-env.js`. It creates `.env` from `.env.example` when needed, then creates relative symlinks from `apps/frontend/.env` and `apps/backend/.env` to `../../.env`, so the repository stays movable.

If either app already has an environment file, pass `--force` to back it up to `.env.backup-<timestamp>` before replacing it with the symlink:

```sh
bun run setup-env --force
```

Shared variables are prefixed with the app that owns the value (`FRONTEND_*` or `BACKEND_*`). Vite public variables use the `VITE_*` prefix:

| Variable                    | Default                           | Consumed by                                       |
| --------------------------- | --------------------------------- | ------------------------------------------------- |
| `FRONTEND_PORT`             | `3030`                            | Frontend dev server; default for `FRONTEND_URL`   |
| `FRONTEND_URL`              | `http://localhost:$FRONTEND_PORT` | Origin the backend accepts browser requests from  |
| `BACKEND_PORT`              | `5000`                            | Backend listen port                               |
| `VITE_API_URL`              | `http://localhost:5000`           | Frontend API client                               |
| `BACKEND_DB_HOST`           | `localhost`                       | Backend database connection                       |
| `BACKEND_DB_PORT`           | `5435`                            | Backend database connection; compose port mapping |
| `BACKEND_DB_USER`           | `postgres`                        | Backend database connection; compose              |
| `BACKEND_DB_PASSWORD`       | `postgres`                        | Backend database connection; compose              |
| `BACKEND_DB_NAME`           | `app`                             | Backend database connection; compose              |
| `BACKEND_S3_ENDPOINT`       | `http://localhost:7072`           | Object storage for photos of payments             |
| `BACKEND_S3_ACCESS_KEY`     | `laundy`                          | Object storage; compose                           |
| `BACKEND_S3_SECRET_KEY`     | none                              | Object storage; compose                           |
| `BACKEND_S3_BUCKET`         | `laundy`                          | Object storage. Created with the first photo      |
| `BACKEND_WHATSAPP_URL`      | none                              | Optional: where GOWA is, for WhatsApp messages    |
| `BACKEND_WHATSAPP_USER`     | none                              | GOWA, needed with the URL; compose                |
| `BACKEND_WHATSAPP_PASSWORD` | none                              | GOWA, needed with the URL; compose                |

If `FRONTEND_PORT` changes, update `server.port` in `apps/frontend/vite.config.ts` to match.

Environment symlinks require a Unix-like shell. On Windows, enable Developer Mode or use an elevated terminal.

## Prisma client

The backend's Prisma client is generated and not committed. Generate it after the environment files are in place, and again whenever `apps/backend/prisma/schema.prisma` changes:

```sh
bun run --cwd apps/backend db:generate
```

Type checks, tests, builds, and the pre-commit hook all need it.

## Development database and object storage

Compose uses `laundy` for development and `laundy-prod` for production. Both services for development bind only to the local machine.

`docker/docker-compose.dev.yml` provides PostgreSQL 18 and [Versity S3 Gateway](https://github.com/versity/versitygw), which stores the photos of payments. It interpolates the `BACKEND_DB_*` and `BACKEND_S3_*` variables from the root `.env`, so pass `--env-file` when running it from the repository root:

```sh
docker compose --env-file .env -f docker/docker-compose.dev.yml up -d
```

Once it is running, apply the migrations to create the tables. Sign-in fails without them:

```sh
bun run --cwd apps/backend db:migrate
```

Data persists in the `postgres18-data` and `s3-data` volumes. If port 7072 is taken, set `BACKEND_S3_PORT` and change `BACKEND_S3_ENDPOINT` with it. Stop it with the same file arguments: `docker compose --env-file .env -f docker/docker-compose.dev.yml down`.

## Running the applications

Run the development servers for both applications:

```sh
bun run dev
```

Open the frontend at [http://localhost:3030](http://localhost:3030). The backend listens on [http://localhost:5000](http://localhost:5000).

## Trying ticket intake

Create two trial shops with made-up staff accounts in the development database. Choose a password for them:

```sh
TRIAL_PASSWORD=... bun run --cwd apps/backend trial:seed
```

The script refuses to run when `NODE_ENV` is `production`.

Shop data opens only on a [registered computer](specs/010_real_sessions.md), so register your browser first at [http://localhost:3030](http://localhost:3030):

1. Sign in as `owner-a@trial.example` and set up two-step sign-in. You need an authenticator app on your phone. If the page says that you can't set it up now, the password is more than a day old: run `bun run --cwd apps/backend shop:owner-link owner-a@trial.example` and choose a new one.
2. Open Computers, register this computer, and sign out.

Everyone from that shop can now sign in on this browser. `counter-a@trial.example` takes in orders, and `combined-a@trial.example` also starts and finishes services. `owner-a@trial.example` can set the [prices](specs/008_service_prices.md) and the [staff](specs/009_staff_access.md).

To check that a save survives a lost reply, use `scripts/drop-reply-proxy.mjs`; its header explains how. The specs for [intake](specs/001_ticket_intake.md), [service progress](specs/002_service_progress.md) and [lists and search](specs/003_ticket_lists_and_search.md) list what is covered.

## Setting up a shop

Nobody can sign up by themselves. Whoever runs Laundy creates a shop with its first owner, and passes the printed link on. The owner does the rest at the shop's computer:

1. Open the link within 24 hours, choose a password, and sign in.
2. Set up two-step sign-in with an authenticator app, and keep the recovery codes somewhere safe. This works within 24 hours after choosing the password.
3. Register the computer under **Settings**, **Computers**, then sign out and in again.
4. Add the staff under **Settings**, **Staff**. They sign in on that computer with only a password. Anywhere else, only owners get in, with a code from their phone. They see [which orders are late](specs/011_owner_overview.md) there, without the customers' names.
5. Under **Settings**, **Shop**, choose the language and write the shop's address, phone number and terms. The language is for the app of everyone in the shop, and for what customers get: notas and WhatsApp messages. A new shop starts in Indonesian.

```sh
bun run --cwd apps/backend shop:create --provider "Laundry Co" \
  --shop "Laundry Co Menteng" --time-zone Asia/Jakarta --mode web \
  --owner-name "Rina" --owner-email rina@example.com
```

If a shop's only owner forgets their password, make them a new link. Check first that you are really talking to them:

```sh
bun run --cwd apps/backend shop:owner-link rina@example.com
```

If they also lost their phone and their recovery codes, add `--reset-second-factor`.

In the production image, run `node dist/src/commands/create-shop.js` or `node dist/src/commands/create-owner-link.js` with `docker exec`.

## WhatsApp messages

Laundy can tell customers on WhatsApp that their order was taken in, that it is ready, and that they have paid. It is optional, and sends nothing until an owner connects a number and turns messages on.

It uses [GOWA](https://github.com/aldinokemal/go-whatsapp-web-multidevice), which connects like WhatsApp Web does. **WhatsApp hasn't approved GOWA, and may ban a number that uses it.** Use a separate number, not the one that customers know.

1. Uncomment the three `BACKEND_WHATSAPP_*` lines in `.env`, and set the password to a random value, such as from `openssl rand -hex 32`.
2. Start GOWA together with the other services, and then start the backend again. In production, use the other compose file, as under "Production images":

   ```sh
   docker compose --env-file .env -f docker/docker-compose.dev.yml --profile whatsapp up -d
   ```

3. The owner signs in, and opens **Settings**, **WhatsApp messages**. There they scan a code with the phone that has the shop's number, check the number, and start the messages.

From then on, the form for a new ticket has a box for customers who agree. The ticket shows what was sent, and says when staff have to call instead. Replies from customers arrive on the shop's phone. That phone has to go online at least every 14 days, or WhatsApp disconnects it.

If port 7073 is taken, set `BACKEND_WHATSAPP_PORT` and change `BACKEND_WHATSAPP_URL` with it. Never make GOWA reachable from outside the server: whoever has its password can read and write messages as the shop. The same goes for its volume, `whatsapp-data`. That volume isn't in the backups, so after a loss the owner scans a new code.

Pass `--profile whatsapp` to every `up` and `down` from then on, or compose leaves GOWA alone. [Spec 017](specs/017_whatsapp_messages.md) has the exact rules.

## Production images

`apps/frontend/Dockerfile` and `apps/backend/Dockerfile` build self-contained production images (turbo prune + Bun install + Node runtime). The frontend image holds only the Nitro build output (`.output`), which has its dependencies bundled. `docker/docker-compose.prod.yml` runs both apps and Versity S3 Gateway for the photos of payments. It intentionally excludes the database — point `BACKEND_DB_*` at an external database:

```sh
docker compose --env-file .env -f docker/docker-compose.prod.yml up -d --build
```

The photos are in the `s3-data` volume of that stack. Set `BACKEND_S3_SECRET_KEY` to a random value, such as from `openssl rand -hex 32`. Only the server itself can reach the storage, at the port `BACKEND_S3_PORT` (7072 by default), so that the backup works. Payments without a photo keep working while the storage is down. The camera only works over HTTPS.

`VITE_API_URL` is inlined into the frontend bundle at build time, so the compose file passes it as a build argument; changing it requires a rebuild of the frontend image. To check that a running frontend serves its page, scripts, styles, and fonts, run `scripts/smoke-frontend.sh http://localhost:3030`. To check that a running backend can set up a shop and let its owner sign in and start on two-step sign-in, run `scripts/smoke-backend.sh http://localhost:5000 http://localhost:3030 <container>`, with `FRONTEND_URL` as the second value. It leaves a test shop in the database, so don't run it against real data. The backend reads its configuration (`BACKEND_PORT`, `FRONTEND_PORT`) from the container environment at runtime.

The backend image doesn't apply database migrations. Before you start a new version, run them from the repository, with `BACKEND_DB_*` pointing at the production database. Sign-in fails on a database without the tables:

```sh
BACKEND_DB_HOST=db.example.com BACKEND_DB_USER=... BACKEND_DB_PASSWORD=... BACKEND_DB_NAME=... \
  bun run --cwd apps/backend db:migrate:deploy
```

Variables you leave out come from `.env`.

When you deploy to real domains, set `FRONTEND_URL` to the frontend's public URL, `BACKEND_AUTH_URL` and `VITE_API_URL` to the backend's, and `BACKEND_AUTH_SECRET` to a random value. Without `FRONTEND_URL`, browsers block the frontend's requests to the backend. Host both apps under the same parent domain, such as `app.example.com` and `api.example.com`; browsers don't send the session cookie between unrelated sites.

In production, each IP address gets 3 sign-in attempts every 10 seconds. Better Auth reads the visitor's address from `X-Forwarded-For`, which works behind one proxy that sets it to a single address. With no proxy, or several in a row, it can't tell visitors apart, so they all share those 3 attempts. Users then see "Too many requests", and the backend logs `Rate limiting could not determine a client IP`. To fix it, name the header your proxy puts the address in, in `apps/backend/src/infra/auth/auth.ts`. For Cloudflare:

```ts
advanced: {
  disableOriginCheck: false,
  ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
},
```

Only name a header that your proxy always overwrites, and make sure the backend can't be reached without going through the proxy. Otherwise an attacker can send a fake address with every attempt and avoid the limit.

## Backups

`db:backup` writes an encrypted file with everything except sessions and password links, while everyone keeps working. `db:restore` brings it back into a new database and compares every record. Both include the photos of payments. Run both from the repository, with `BACKEND_DB_*` pointing at the production database, as for the migrations, and `BACKEND_S3_*` at its object storage. They need GnuPG, and PostgreSQL's tools in the server's version or Docker. Always give whole paths.

1. On your own computer, not on the server, make a key. Choose a strong passphrase, and keep a copy of the private key somewhere else, because without it no backup can be opened:

   ```sh
   gpg --quick-gen-key "Laundy backups" default default never
   gpg --armor --export "Laundy backups" > laundy-backup.pub
   gpg --armor --export-secret-keys "Laundy backups" > laundy-backup.private
   ```

2. Copy only `laundy-backup.pub` to the server. Make a backup every day after closing, and before every migration:

   ```sh
   bun run --cwd apps/backend db:backup --to /backups --key /etc/laundy/laundy-backup.pub
   ```

   With cron, go to the repository first, and give the whole path to `bun`, which `command -v bun` prints:

   ```
   0 23 * * * cd /srv/laundy && /usr/local/bin/bun run --cwd apps/backend db:backup --to /backups --key /etc/laundy/laundy-backup.pub
   ```

   Photos go into the folder `photos` beside the backups, each encrypted and copied only once. They belong to every backup in `/backups`, so never delete that folder with an old backup.

   It ends with an exit code other than 0 if anything went wrong, so make sure that someone hears about that. It gives up when a migration runs at the same time.

3. Copy the file and the folder `photos` away from the server and its hosting account, and keep the printed SHA-256 checksum in a third place. The key doesn't prove who made a file, so compare the checksum before you restore one.
4. Keep `BACKEND_AUTH_SECRET` with the private key. It isn't in the backup, and without it nobody's authenticator app works any more.
5. Every month, check on your own computer that a backup really works. Keep `photos` beside the file. This uses the PostgreSQL server that your `.env` names, leaves the object storage alone, and removes the records again:

   ```sh
   bun run --cwd apps/backend db:restore --from <whole path of the file> --into laundy_check --check
   ```

   On another computer, first run `gpg --import laundy-backup.private`.

Without `--check`, the records stay in the new database, for the recovery below. Until everything is compared, its name ends in `_unfinished`. If a power cut leaves such a database behind, drop it, because it holds customer data.

Nothing deletes old backups or photos. How long to keep them, where, and who looks after them has to be decided before real customer data is stored.

## Recovery

When the database is lost, everything since the last backup is missing: orders, payments, pickups, and who may still sign in. These steps make sure that nobody gets their laundry or pays twice because of that. Keep the shop on paper until step 5.

1. Stop the backend. Restore the newest backup into a new database, as above but without `--check`. If the old database still exists, leave it as it is. The photos go back into the object storage that `BACKEND_S3_*` names, so start that first. If some are missing, the command says how many and fails, but the records are complete.
2. Set `BACKEND_DB_NAME` to the new database. If the restore named migrations that are missing, apply them:

   ```sh
   bun run --cwd apps/backend db:migrate:deploy
   ```

3. Begin the recovery. It is for every shop in the database, and Laundy doesn't start on it before:

   ```sh
   bun run --cwd apps/backend shop:begin-recovery --database <new database>
   ```

   It ends every password, link and session, and removes every shop computer. Ticket numbers jump ahead, so that no number is given out twice. Every open order is blocked until an owner has checked it. The command prints which period is missing, and each shop's ID and owners as the backup knows them.

   If the records came back in another way, such as from your hosting provider's own copy, add until when they go: `--records-until 2026-12-26T23:00:00+07:00`.

4. Start the backend. With the production images, use `up -d` as when you deploy, because `restart` keeps the old `BACKEND_DB_NAME`.

   Find out who owns the shop today. The backup may still name someone who has left, so never make a link only because it does. Make the link of today's owner, with `--reset-second-factor` if they have another phone by now:

   ```sh
   bun run --cwd apps/backend shop:owner-link rina@example.com
   ```

   If they became an owner after the backup, add `--make-owner`. If the backup doesn't know them at all, add them with the shop's ID from step 3:

   ```sh
   bun run --cwd apps/backend shop:add-owner --shop-id <ID> \
     --owner-name "Rina" --owner-email rina@example.com
   ```

5. The owner chooses a password, signs in with a code, and then:
   - looks through **Staff**, ends the access of anyone who has left, and makes a link for everyone else;
   - registers the shop's computers again under **Computers**;
   - compares **Prices** with the current ones;
   - connects the number again under **WhatsApp messages**, if the shop used it and its connection was lost too;
   - checks each order in the list **Not checked** at the shop. One that nobody can explain stays blocked.
6. Take in the orders again that came after the backup, going by the bags and paper tickets. Put the old number after the customer's name, such as `Ibu Sari (W-0017)`, because that is the one on their paper ticket and the search finds it there. Write the new number on the bag, and on the paper ticket when they come. If a customer had paid already, record the payment without asking for money.

Never start the backend on the old database again afterwards.

With the production images, run the commands of steps 3 and 4 in a container of their own. `docker exec` isn't reliable while the backend refuses to start and keeps restarting. The other commands are `create-owner-link.js` and `add-owner.js`:

```sh
docker compose --env-file .env -f docker/docker-compose.prod.yml run --rm backend \
  node dist/src/commands/begin-recovery.js --database <new database>
```

## Common commands

Run these commands from the repository root:

```sh
bun run dev
bun run build
bun run lint
bun run lint:fix
bun run format:check
bun run check-types
bun run test
```

Each command runs the corresponding Turborepo task across the workspaces that define it.

A Husky pre-commit hook runs oxlint fixes and Prettier on staged files, then type checks and unit tests. `bun install` sets it up.

The backend e2e tests run separately and need PostgreSQL and Versity S3 Gateway, such as the [development services](#development-database-and-object-storage):

```sh
bun run --cwd apps/backend test:e2e
```

They create and migrate their own database, named after `BACKEND_DB_NAME` with `_test` added, and use a bucket named after `BACKEND_S3_BUCKET` with `-test` added, so they don't touch your development data.

GitHub Actions runs the same checks, plus builds and backend e2e tests, on pull requests and pushes to `main`. It also builds both production images and starts them, then checks that the frontend's page and assets load and that a new shop's owner can sign in on the backend.

### Run one workspace

Use Turborepo filters with the actual workspace names, `frontend` and `backend`:

```sh
bunx turbo run dev --filter=frontend
bunx turbo run build --filter=frontend
bunx turbo run lint --filter=frontend
bunx turbo run check-types --filter=frontend
bunx turbo run test --filter=frontend

bunx turbo run dev --filter=backend
bunx turbo run build --filter=backend
bunx turbo run lint --filter=backend
bunx turbo run test --filter=backend
```

You can also run an application's package scripts directly:

```sh
bun run --cwd apps/frontend dev
bun run --cwd apps/backend dev
```

## Repository layout

```text
apps/
  frontend/
    src/routes/          # TanStack Router file-based routes
    src/components/      # Shared and shadcn/ui components
    src/lib/              # Query, form, and API services
  backend/
    src/                  # NestJS modules and shared server code
packages/
  oxlint-config/
  typescript-config/
```

## Coding agents

`AGENTS.md` files hold the rules for the repository and each app. Step-by-step recipes for common tasks are skills in `.agents/skills`, with a link to each one in `.claude/skills` for Claude Code. Edit the files in `.agents/skills`.

`bunx skills update` undoes a local fix in the `shadcn` skill. Afterwards, change the command near the top of `.agents/skills/shadcn/SKILL.md` back to `bunx --bun shadcn@latest info --json -c apps/frontend`; the original uses `npx`, which fails here and stops the skill from loading in Claude Code.

The links are symlinks, so on Windows enable Developer Mode and Git's `core.symlinks` before cloning.

## Further reading

- [TanStack Start](https://tanstack.com/start/latest)
- [NestJS](https://docs.nestjs.com)
- [Turborepo](https://turborepo.dev/docs)
- [Bun](https://bun.sh/docs)
