import { afterEach, beforeEach, vi, type Mock } from "vitest";

/** What every picture becomes, because the test browser can't draw. */
export const JPEG = "/9j/fakephoto/9k=";

export const pictureFile = (name = "qris.png") =>
  new File(["picture"], name, { type: "image/png" });

/** Lets pages read and draw pictures. Files named "broken" can't be read. */
export function stubPictures() {
  const drawn = {
    /** The size of the last picture that was drawn. */
    size: null as { width: number; height: number } | null,
    /** The size of the pictures that are read. */
    original: { width: 3000, height: 4000 },
    /** What comes out of drawing at this quality. */
    encode: (_quality: number) => JPEG,
  };

  beforeEach(() => {
    drawn.size = null;
    drawn.original = { width: 3000, height: 4000 };
    drawn.encode = () => JPEG;

    vi.stubGlobal("createImageBitmap", (file: File) =>
      file.name.startsWith("broken")
        ? Promise.reject(new Error("Can't be decoded"))
        : Promise.resolve({ ...drawn.original, close: () => undefined }),
    );

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: () => undefined,
      drawImage: (
        _source: unknown,
        _x: number,
        _y: number,
        width: number,
        height: number,
      ) => {
        drawn.size = { width, height };
      },
    } as unknown as RenderingContext);

    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(
      (_type, quality) =>
        `data:image/jpeg;base64,${drawn.encode(quality as number)}`,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  return drawn;
}

/** Gives the page a camera, or one that fails with this error. */
export function stubCamera(failure?: string): {
  track: { stop: Mock };
  getUserMedia: Mock;
} {
  const track = { stop: vi.fn() };

  const getUserMedia = vi.fn(() =>
    failure
      ? Promise.reject(new DOMException("No", failure))
      : Promise.resolve({ getTracks: () => [track] }),
  );

  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });

  return { track, getUserMedia };
}

export function removeCamera() {
  Reflect.deleteProperty(navigator, "mediaDevices");
}
