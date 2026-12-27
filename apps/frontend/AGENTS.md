# Frontend guidelines

TanStack Start on Vite, with Tailwind CSS 4, shadcn/ui on Base UI, and TanStack Query and Form. To call the backend, use the `add-api-query` skill. To build a form, use the `add-form` skill. To change anything a user sees, use the `handling-ui-changes` skill first, however small the change is.

## Where things go

| Path                             | Holds                                                         |
| -------------------------------- | ------------------------------------------------------------- |
| `src/routes`                     | File-based routes; `routeTree.gen.ts` is generated from these |
| `src/components/ui`              | Reusable primitives, such as `Button`                         |
| `src/components/forms`           | Forms                                                         |
| `src/components/<domain>`        | Other components for one domain                               |
| `src/lib/services/api/<domain>`  | Backend requests and query options                            |
| `src/lib/hooks`, `src/lib/utils` | Shared hooks and helpers                                      |

Use the `@/` alias for imports from `src`, and kebab-case file names.

## Server rendering

Routes and everything they import run on the server first, then in the browser.

- **Never name a file `*.client.*` or `*.server.*` unless it must only run on that side.** TanStack Start blocks the import on the other side, which fails the production build.
- **The server doesn't have the visitor's cookies when it calls the backend.** Anything that needs a signed-in user gets a 401 there, so load it in the browser with `useQuery`. Don't load it in a route loader or with `useSuspenseQuery`.
- Don't use `window`, `Date.now()`, or `Math.random()` while rendering. The server and browser results would differ.
- `getRouter()` creates a `QueryClient` for each request. Never create one at module level, because it would share data between visitors. The SSR integration already adds the `QueryClientProvider`.

## Routes

- After adding, renaming, or removing a route file, run `bun run --cwd apps/frontend build` to update `routeTree.gen.ts`, and commit it. The dev server does this too. Type checks fail until it's updated.
- Set the title and description with the route's `head` function.
- Add `pendingComponent`, `errorComponent`, and `notFoundComponent` where the route needs its own. The root route has the app-wide 404 page.
- Keep route files small, and move larger UI to `src/components/<domain>`.

## Environment variables

Browser code can only read `import.meta.env.VITE_*`. These values are public and fixed at build time, so never put a secret in one or read a `BACKEND_*` variable.

## UI

- Use the primitives in `src/components/ui` before building your own. Add missing ones with the `shadcn` skill: run `bunx --bun shadcn@latest add <name>` in `apps/frontend`, not `npx`, then `bun run lint:fix` from the root.
- Show the keyboard focus with `focus-visible:outline-2` and an offset. Don't add `outline-none` to the same element: in Tailwind 4 it also hides that outline.
- Combine conditional classes with `cn`, not string interpolation. Space children with `gap-*` on a flex or grid parent, not `space-*`.
- Use the theme colours from `src/styles/globals.css`, such as `text-muted-foreground`.
- Every input needs a label. Link its errors with `aria-describedby` and set `aria-invalid`. Announce errors with `role="alert"`.
- Handle the loading and error states of every request.

## Texts

The app is in English and Indonesian, and so are the papers in `components/nota` and the WhatsApp messages of the backend. An owner chooses one language for the whole shop.

- Show every text with `t("Save")` from `@/lib/i18n`, and add its Indonesian text to `src/lib/i18n/indonesian.ts`. Use `t("{count} services", { count })` for parts, and `rich` for a sentence with elements in it.
- Call `t` while rendering, never in a constant at module level. For a text that is kept for later, such as a Zod message, use `textKey` and translate it where it is shown.
- Format amounts, quantities and times with `src/lib/utils/pricing.ts` and `shop-time.ts`, which follow the language. Never compare a shown text to decide something.
- A new message of the backend needs an Indonesian text in `src/lib/i18n/server-messages.ts`. Without one, people see the fallback of the page.

## Builds and tests

- `bun run build` writes a self-contained server to `.output` with Nitro, and `bun run start` runs it. Run `scripts/smoke-frontend.sh <url>` from the repository root to check that a running build serves its assets.
- **Type checks don't catch blocked imports, so run a build after changing routes or API code.**
- Tests are `*.spec.ts` or `*.spec.tsx` files next to the code, run with Vitest and Testing Library in jsdom: `bun run --cwd apps/frontend test`. In `src/routes`, start the file name with `-`, or the router warns that it isn't a route.
