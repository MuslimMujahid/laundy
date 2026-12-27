import { onlineManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WhatsappStatus } from "@/lib/services/api/whatsapp/whatsapp.api";
import {
  createFakeApi,
  ok,
  refused,
  shopSession,
} from "@/lib/testing/fake-api";
import { button, press, renderPage } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import { Whatsapp } from "./whatsapp";

const STATUS = "GET /whatsapp";
const QR = "POST /whatsapp/qr";
const CODE_ALT = "Code to scan with the shop's phone";
const LINKED = { state: "linked", phone: "6281200000000" } as const;

const status = (
  isOn: boolean,
  link: WhatsappStatus["link"],
): WhatsappStatus => ({
  isOn,
  link,
  examples: {
    received: "Halo, sudah kami terima",
    ready: "Tiket *W-1* sudah siap",
    paid: "Pembayaran sudah kami terima",
    readyForDelivery: "Cucian siap kami antar",
    onTheWay: "Cucian sedang kami antar",
  },
});

const api = createFakeApi();

beforeEach(() => {
  api.on[STATUS] = ok(status(false, { state: "unlinked" }));
  api.on[QR] = ok({ qr: { png: "cGljdHVyZQ==", expiresInSeconds: 30 } });
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

const open = () => renderPage(() => <Whatsapp session={shopSession()} />);
const code = () => screen.queryByRole<HTMLImageElement>("img");

const wait = async (ms: number) => {
  await act(() => vi.advanceTimersByTimeAsync(ms));
};

describe("025 D1: the messages about a delivery", () => {
  it.each([
    [true, 1],
    [false, 0],
  ])("show if the shop delivers: %s", async (offersDelivery, count) => {
    const session = shopSession();

    await renderPage(() => (
      <Whatsapp
        session={{ ...session, shop: { ...session.shop, offersDelivery } }}
      />
    ));

    expect(screen.queryAllByText("Cucian siap kami antar")).toHaveLength(count);

    expect(screen.queryAllByText("Cucian sedang kami antar")).toHaveLength(
      count,
    );
  });
});

describe("connecting the shop's number", () => {
  it("warns first, and only asks for a code once the owner wants it", async () => {
    await open();
    screen.getByText("Customers get no messages");
    screen.getByText("Use a separate number for this.");
    screen.getByText("Halo, sudah kami terima");
    screen.getByText("Pembayaran sudah kami terima");
    expect(screen.getByText("W-1").tagName).toBe("STRONG");
    expect(api.count(QR)).toBe(0);

    await press("Connect the number");
    expect(screen.getByAltText(CODE_ALT)).toBe(code());
    expect(code()?.src).toBe("data:image/png;base64,cGljdHVyZQ==");

    expect(api.sent).toEqual([{ url: "/whatsapp/qr", membershipId: "ratna" }]);

    await press("Cancel");
    expect(code()).toBeNull();
    button("Connect the number");
  });

  it("notices the scan, but sends nothing until the owner starts it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open();
    await press("Connect the number");

    api.on[STATUS] = ok(status(false, LINKED));
    await wait(3000);
    screen.getByText("+6281200000000 is connected");
    expect(code()).toBeNull();
    expect(api.sent).toHaveLength(1);

    api.on["POST /whatsapp/on"] = ok(status(true, LINKED));
    api.on[STATUS] = ok(status(true, LINKED));
    await press("Start sending messages");
    screen.getByText("Customers get messages from +6281200000000");

    expect(api.sent[1]).toEqual({
      url: "/whatsapp/on",
      membershipId: "ratna",
    });
  });

  it("replaces a code that ran out, but not forever", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open();
    await press("Connect the number");
    await wait(31_000);
    expect(api.count(QR)).toBe(2);
    expect(code()).not.toBeNull();

    for (let time = 0; time < 12; time += 1) {
      await wait(31_000);
    }

    expect(api.count(QR)).toBe(10);
    expect(code()).toBeNull();

    await press("Show a new code");
    expect(api.count(QR)).toBe(11);
    expect(code()).not.toBeNull();
  });

  it("says why there is no code", async () => {
    api.on[QR] = refused(503, "WHATSAPP_UNAVAILABLE");
    await open();
    await press("Connect the number");
    screen.getByText("Refused: WHATSAPP_UNAVAILABLE");
    api.on[QR] = ok({ qr: { png: "bmV3", expiresInSeconds: 30 } });
    await press("Show a new code");
    expect(code()?.src).toContain("bmV3");
  });
});

describe("stopping", () => {
  beforeEach(() => {
    api.on[STATUS] = ok(status(true, LINKED));
    api.on["POST /whatsapp/off"] = ok(status(false, { state: "unlinked" }));
  });

  it("asks first", async () => {
    await open();
    await press("Stop messages");
    expect(api.sent).toEqual([]);

    api.on[STATUS] = ok(status(false, { state: "unlinked" }));
    await press("Yes, stop");
    expect(api.sent).toEqual([{ url: "/whatsapp/off", membershipId: "ratna" }]);
    screen.getByText("Customers get no messages");
  });

  it("shows how things are after it only half worked", async () => {
    await open();
    await press("Stop messages");
    api.on["POST /whatsapp/off"] = refused(503, "WHATSAPP_UNAVAILABLE");
    api.on[STATUS] = ok(status(false, LINKED));
    await press("Yes, stop");
    screen.getByText("That didn't work completely");
    screen.getByText("+6281200000000 is connected");
    button("Disconnect the number");
  });

  it("isn't possible while disconnected", async () => {
    await open();
    act(() => onlineManager.setOnline(false));
    await settle();
    expect(button("Stop messages").getAttribute("aria-disabled")).toBe("true");
    screen.getByText(/^Disconnected/);
  });
});

describe("017 A19: without WhatsApp", () => {
  it("says that the server has none", async () => {
    api.on[STATUS] = ok(status(false, { state: "not_set_up" }));
    await open();
    screen.getByText("WhatsApp isn't set up on this server");
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("says that it can't be reached, and can still be stopped", async () => {
    api.on[STATUS] = ok(status(true, { state: "unavailable" }));
    await open();
    screen.getByText("WhatsApp can't be reached right now");
    button("Stop messages");
  });

  it("says that messages wait when the phone disconnected the number", async () => {
    api.on[STATUS] = ok(status(true, { state: "unlinked" }));
    await open();
    screen.getByText("The shop's number isn't connected");
    button("Connect the number");
  });

  it("offers to try again when the page can't be loaded", async () => {
    api.on[STATUS] = refused(500);
    await open();
    screen.getByText("Couldn't load this page");
  });
});
