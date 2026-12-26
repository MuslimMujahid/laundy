/** The backend refuses anything larger. */
const MAX_BYTES = 400_000;

/** From the best picture to the smallest that can still be read. */
const ATTEMPTS = [
  { longestSide: 1280, quality: 0.75 },
  { longestSide: 1280, quality: 0.55 },
  { longestSide: 1024, quality: 0.5 },
  { longestSide: 800, quality: 0.4 },
];

type Picture = {
  source: CanvasImageSource;
  width: number;
  height: number;
};

/**
 * Makes a small JPEG in Base64. Drawing it again also leaves out what a phone
 * adds to a photo, such as the place where it was taken.
 */
export function toPhoto({ source, width, height }: Picture): string {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context || width === 0 || height === 0) {
    throw new Error("There is no picture to draw");
  }

  for (const { longestSide, quality } of ATTEMPTS) {
    const scale = Math.min(1, longestSide / Math.max(width, height));

    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    // A JPEG shows transparent parts as black.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);

    const [type, base64 = ""] = canvas
      .toDataURL("image/jpeg", quality)
      .split(",");

    if (type !== "data:image/jpeg;base64") {
      throw new Error("This browser can't make a JPEG");
    }

    if ((base64.length / 4) * 3 <= MAX_BYTES) {
      return base64;
    }
  }

  throw new Error("The picture stays too large");
}

/** Reads a picture from the device. Fails if the browser can't show it. */
export async function readPicture(file: Blob): Promise<string> {
  const source = await createImageBitmap(file);

  try {
    return toPhoto({ source, width: source.width, height: source.height });
  } finally {
    source.close();
  }
}

/** For the `src` of an image. */
export const toPhotoUrl = (base64: string) =>
  `data:image/jpeg;base64,${base64}`;
