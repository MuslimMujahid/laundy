/**
 * Loses replies on purpose, to check that a save survives it. The backend gets
 * the whole request and commits; only its reply never reaches the browser.
 *
 *   node scripts/drop-reply-proxy.mjs [listen-port] [backend-port]
 *   VITE_API_URL=http://localhost:5001 bun run --cwd apps/frontend dev
 *   curl -X POST http://localhost:5001/__proxy/drop-saves
 *
 * Modes: pass, drop-saves, drop-saves-and-actions (a ticket still opens, but
 * the lookup of a saved action fails), and drop-saves-and-lookups.
 */
import { createServer, request } from "node:http";

const listenPort = Number(process.argv[2] ?? 5001);
const backendPort = Number(process.argv[3] ?? 5000);

const MODES = [
  "pass",
  "drop-saves",
  "drop-saves-and-actions",
  "drop-saves-and-lookups",
];
let mode = "pass";

function mustDrop({ method, url }) {
  const isSave =
    method === "POST" &&
    (url === "/tickets" ||
      url === "/rates" ||
      url === "/staff" ||
      url === "/shop-computers" ||
      url.startsWith("/api/auth/two-factor/") ||
      url.startsWith("/second-factor/") ||
      url === "/api/auth/reset-password" ||
      /^\/staff\/[^/]+\/(access|password-link|second-factor\/reset)$/.test(
        url,
      ) ||
      /^\/shop-computers\/[^/]+\/remove$/.test(url) ||
      /^\/tickets\/[^/]+\/(lines\/[^/]+\/progress|payment|collection|correction|cancellation|check|holds(\/[^/]+\/resolution)?)$/.test(
        url,
      ));
  const isActionLookup = method === "GET" && url.startsWith("/actions/");
  const isTicketLookup =
    method === "GET" && url.startsWith("/tickets/by-reference/");

  return (
    (isSave && mode !== "pass") ||
    (isActionLookup && mode.startsWith("drop-saves-and-")) ||
    (isTicketLookup && mode === "drop-saves-and-lookups")
  );
}

createServer((incoming, outgoing) => {
  const newMode = incoming.url.match(/^\/__proxy\/(.+)$/)?.[1];

  if (newMode) {
    const isKnown = incoming.method === "POST" && MODES.includes(newMode);

    mode = isKnown ? newMode : mode;
    outgoing.writeHead(isKnown ? 200 : 400).end(`${mode}\n`);

    return;
  }

  const drop = mustDrop(incoming);

  const forwarded = request(
    {
      host: "localhost",
      port: backendPort,
      method: incoming.method,
      path: incoming.url,
      headers: incoming.headers,
    },
    (reply) => {
      if (!drop) {
        outgoing.writeHead(reply.statusCode, reply.headers);
        reply.pipe(outgoing);

        return;
      }

      reply.resume().on("end", () => {
        // The path only: bodies hold customer details.
        console.log(
          `dropped ${reply.statusCode} ${incoming.method} ${incoming.url}`,
        );

        outgoing.destroy();
      });
    },
  );

  forwarded.on("error", (error) => {
    console.error(`backend unreachable: ${error.message}`);
    outgoing.destroy();
  });

  incoming.pipe(forwarded);
}).listen(listenPort, "127.0.0.1", () => {
  console.log(`:${listenPort} -> :${backendPort}, mode "${mode}"`);
});
