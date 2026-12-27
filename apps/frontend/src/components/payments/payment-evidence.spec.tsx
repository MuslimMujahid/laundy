import { cleanup, fireEvent, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  JPEG,
  pictureFile,
  removeCamera,
  stubCamera,
  stubPictures,
} from "@/lib/testing/fake-pictures";
import { button, press, renderPage, type } from "@/lib/testing/render-page";
import { settle } from "@/lib/testing/settle";
import {
  NO_EVIDENCE,
  PaymentEvidenceFields,
  readEvidence,
} from "./payment-evidence";

stubPictures();
afterEach(removeCamera);

let draft = NO_EVIDENCE;

function Fields({ startsFocused = false }) {
  const [current, setCurrent] = useState(NO_EVIDENCE);

  useEffect(() => {
    draft = current;
  });

  return (
    <PaymentEvidenceFields
      draft={current}
      isLocked={false}
      startsFocused={startsFocused}
      onChange={(change) => setCurrent((before) => ({ ...before, ...change }))}
    />
  );
}

const radio = (name: string) => screen.getByRole("radio", { name });
const photo = () => screen.queryByRole("img");
const REASON = "Why is there no photo?";

async function choose(method: string) {
  await renderPage(() => <Fields />);
  fireEvent.click(radio(method));
}

async function choosePicture(name?: string) {
  const input = document.querySelector("input[type=file]");

  if (!input) {
    throw new Error("There is no way to choose a picture");
  }

  fireEvent.change(input, { target: { files: [pictureFile(name)] } });
  await settle();
}

async function openCamera() {
  await press("Take a photo");

  const video = document.querySelector("video");

  if (video) {
    Object.defineProperty(video, "videoWidth", { value: 1280 });
    Object.defineProperty(video, "videoHeight", { value: 720 });
    fireEvent.loadedData(video);
  }
}

describe("how the customer paid", () => {
  it("starts at the first method, with none of them chosen", async () => {
    await renderPage(() => <Fields startsFocused />);

    expect(document.activeElement).toBe(radio("Cash"));

    expect(
      screen.getAllByRole("radio").map(({ ariaChecked }) => ariaChecked),
    ).toEqual(["false", "false", "false"]);

    expect(readEvidence(draft).missing).toMatch(/^Choose how/);
  });

  it("leaves the focus where it was, unless its button is gone", async () => {
    await renderPage(() => <Fields />);
    expect(document.activeElement).toBe(document.body);
  });

  it("asks for nothing else for cash", async () => {
    await choose("Cash");

    expect(screen.queryByText(/^Photo of/)).toBeNull();
    expect(readEvidence(draft).evidence).toEqual({ method: "cash" });
  });

  it.each([
    ["Transfer", "transfer"],
    ["QRIS", "qris"],
  ])("asks for a photo for %s", async (label, method) => {
    await choose(label);
    expect(readEvidence(draft).missing).toBe("Add the photo first.");
    await choosePicture();

    expect(photo()?.getAttribute("src")).toBe(`data:image/jpeg;base64,${JPEG}`);
    expect(readEvidence(draft).evidence).toEqual({ method, photo: JPEG });
  });

  it("keeps the photo, but never sends it with cash", async () => {
    await choose("QRIS");
    await choosePicture();
    fireEvent.click(radio("Cash"));
    expect(readEvidence(draft).evidence).toEqual({ method: "cash" });

    radio("Transfer").focus();
    fireEvent.click(radio("Transfer"));
    expect(photo()).toBeTruthy();
    expect(document.activeElement).toBe(radio("Transfer"));
  });
});

describe("the camera", () => {
  it("takes a photo, shows it and turns itself off", async () => {
    const { track, getUserMedia } = stubCamera();

    await choose("QRIS");
    await openCamera();

    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false }),
    );

    await press("Take the photo");
    expect(photo()).toBeTruthy();
    expect(photo()?.parentElement).toBe(document.activeElement);
    expect(track.stop).toHaveBeenCalled();
    expect(draft.photo).toBe(JPEG);
  });

  it.each(["Close the camera", "Cash", "leaving the page"])(
    "turns off with: %s",
    async (how) => {
      const { track } = stubCamera();

      await choose("QRIS");
      await openCamera();
      expect(track.stop).not.toHaveBeenCalled();

      if (how === "Cash") {
        fireEvent.click(radio("Cash"));
      } else if (how === "Close the camera") {
        await press(how);
        expect(document.activeElement).toBe(button("Take a photo"));
      } else {
        cleanup();
      }

      expect(track.stop).toHaveBeenCalled();
    },
  );

  it.each([
    ["NotAllowedError", /^The camera is blocked/],
    ["NotFoundError", /^This device has no camera/],
    ["NotReadableError", /^The camera didn't start/],
  ])("says why it can't be used: %s", async (failure, message) => {
    stubCamera(failure);
    await choose("QRIS");
    await press("Take a photo");

    expect(screen.getByRole("alert").textContent).toMatch(message);
    expect(button("Choose a picture")).toBeTruthy();
    expect(button("No photo")).toBeTruthy();
    expect(document.activeElement).toBe(button("Take a photo"));
  });

  it("says that it needs a secure connection", async () => {
    await choose("QRIS");
    await press("Take a photo");
    expect(screen.getByRole("alert").textContent).toMatch(/https/);
  });
});

describe("a picture from the device", () => {
  it("can be another one after a file that isn't a picture", async () => {
    await choose("Transfer");
    await choosePicture("broken.pdf");

    expect(screen.getByRole("alert").textContent).toBe(
      "This picture can't be read. Choose a JPEG or PNG.",
    );

    expect(draft.photo).toBeNull();
    await choosePicture();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(draft.photo).toBe(JPEG);
  });

  it("can be replaced", async () => {
    await choose("Transfer");
    await choosePicture();
    await press("Use another photo");
    expect(photo()).toBeNull();
    expect(document.activeElement).toBe(button("Take a photo"));
  });
});

describe("no photo", () => {
  it("needs a reason", async () => {
    await choose("Transfer");
    await press("No photo");
    expect(document.activeElement).toBe(screen.getByLabelText(REASON));
    expect(readEvidence(draft).missing).toMatch(/^Write down why/);

    type(REASON, "  ");
    expect(readEvidence(draft).evidence).toBeNull();

    type(REASON, " Camera is broken ");

    expect(readEvidence(draft).evidence).toEqual({
      method: "transfer",
      missingPhotoReason: "Camera is broken",
    });

    type(REASON, "x".repeat(201));

    expect(screen.getByRole("alert").textContent).toBe(
      "Use at most 200 characters",
    );

    expect(readEvidence(draft).evidence).toBeNull();
  });

  it("can still become a photo", async () => {
    await choose("Transfer");
    await press("No photo");
    type(REASON, "Camera is broken");
    await press("Add a photo after all");
    await choosePicture();

    expect(readEvidence(draft).evidence).toEqual({
      method: "transfer",
      photo: JPEG,
    });
  });
});
