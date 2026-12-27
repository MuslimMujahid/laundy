import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach } from "vitest";
import { api } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";

/** `body` is the whole body, because Better Auth doesn't wrap its answers. */
type Reply = { status: number; body?: unknown } | "no reply";

/** Gets what was sent: the body, or the query of a request without one. */
type Handler =
  Reply | ((body: Record<string, unknown>) => Reply | Promise<Reply>);

export const ok = (data?: unknown): Reply => ({ status: 200, body: { data } });

export const refused = (status: number, code = "REFUSED"): Reply => ({
  status,
  body: { error: { code, message: `Refused: ${code}`, details: {} } },
});

export const authRefused = (status: number, code: string): Reply => ({
  status,
  body: { code, message: `Refused: ${code}` },
});

export const shopSession = (
  changes: Partial<ShopSession> = {},
): ShopSession => ({
  shop: {
    id: "shop-a",
    name: "Shop A",
    timeZone: "Asia/Jakarta",
    operatingMode: "web",
    sendsWhatsapp: false,
    // Shops start in Indonesian, but most tests read English.
    language: "en",
    offersDelivery: false,
    offersPickup: false,
    hasOpenPickups: false,
  },
  membershipId: "ratna",
  staffName: "Ratna",
  roles: ["owner"],
  context: "shop",
  computerName: "Counter",
  idleMinutes: 30,
  secondFactor: false,
  recoveries: [],
  ...changes,
});

/** Stands in for the network under the real Axios client, in every test. */
export function createFakeApi() {
  const originalAdapter = api.defaults.adapter;

  const fake = {
    /** What to answer, such as `on["GET /staff"]`. */
    on: {} as Record<string, Handler>,
    /** The changes that were sent, in order. */
    sent: [] as Record<string, unknown>[],
    /** How often something was asked for, such as `count("GET /staff")`. */
    count: (request: string) => requests.filter((r) => r === request).length,
  };

  let requests: string[] = [];

  beforeEach(() => {
    requests = [];
    fake.on = {};
    fake.sent = [];

    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const { method = "get", url = "" } = config;
      const name = `${method.toUpperCase()} ${url}`;
      const handler = fake.on[name];

      const body = (
        config.data ? JSON.parse(config.data as string) : (config.params ?? {})
      ) as Record<string, unknown>;

      requests.push(name);

      if (method !== "get") {
        fake.sent.push({ url, ...body });
      }

      if (handler === undefined) {
        throw new Error(`Unexpected request: ${name}`);
      }

      const reply =
        typeof handler === "function" ? await handler(body) : handler;

      if (reply === "no reply") {
        throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
      }

      const response = {
        status: reply.status,
        data: reply.body,
        statusText: "",
        headers: {},
        config,
      };

      if (reply.status >= 400) {
        throw new AxiosError("Failed", undefined, config, undefined, response);
      }

      return response;
    };
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  return fake;
}
