import { describe, expect, it } from "vitest";
import { JPEG, pictureFile, stubPictures } from "@/lib/testing/fake-pictures";
import { readPicture } from "./photo";

const drawn = stubPictures();

/** Base64 for this many bytes. */
const base64Of = (bytes: number) => "A".repeat(Math.ceil(bytes / 3) * 4);

describe("readPicture", () => {
  it("makes a large picture smaller without changing its shape", async () => {
    await expect(readPicture(pictureFile())).resolves.toBe(JPEG);
    expect(drawn.size).toEqual({ width: 960, height: 1280 });
  });

  it("never makes a small picture larger", async () => {
    drawn.original = { width: 300, height: 200 };
    await readPicture(pictureFile());
    expect(drawn.size).toEqual({ width: 300, height: 200 });
  });

  it("goes on until the photo is small enough for the backend", async () => {
    drawn.encode = (quality) => base64Of(quality > 0.5 ? 500_000 : 390_000);

    const jpeg = await readPicture(pictureFile());

    expect((jpeg.length / 4) * 3).toBeLessThanOrEqual(400_000);
    expect(drawn.size).toEqual({ width: 768, height: 1024 });
  });

  it("fails for a picture that stays too large or can't be read", async () => {
    await expect(readPicture(pictureFile("broken.png"))).rejects.toThrow();
    drawn.encode = () => base64Of(500_000);
    await expect(readPicture(pictureFile())).rejects.toThrow();
  });
});
