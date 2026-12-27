import { useEffect, useRef, useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import { t, textKey, type PlainText } from "@/lib/i18n";
import { toPhoto } from "@/lib/utils/photo";

type CameraProps = {
  onPhoto: (jpeg: string) => void;
  onClose: () => void;
  /** Called with a sentence that says why there is no picture. */
  onFailure: (message: PlainText) => void;
};

function describeFailure(error: unknown): PlainText {
  const name = error instanceof DOMException ? error.name : null;

  if (name === "NotAllowedError") {
    return textKey(
      "The camera is blocked. Allow it for this page in the browser, or choose a picture instead.",
    );
  }

  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return textKey("This device has no camera. Choose a picture instead.");
  }

  return textKey(
    "The camera didn't start. Another app may be using it. Try again, or choose a picture instead.",
  );
}

/** The device's camera, on for only as long as this is on the page. */
export function Camera({ onPhoto, onClose, onFailure }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isReady, setIsReady] = useState(false);
  const onFailureRef = useRef(onFailure);

  useEffect(() => {
    onFailureRef.current = onFailure;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let isGone = false;

    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    async function start() {
      // Browsers leave this out on a page without HTTPS.
      if (!("mediaDevices" in navigator)) {
        onFailureRef.current(
          textKey(
            "The camera only works over a secure connection (https). Choose a picture instead.",
          ),
        );

        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
      } catch (error) {
        if (!isGone) {
          onFailureRef.current(describeFailure(error));
        }

        return;
      }

      // Closed while the browser was still asking for permission.
      if (isGone) {
        stop();
      } else if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    }

    void start();

    return () => {
      isGone = true;
      stop();
    };
  }, []);

  function takePhoto() {
    const video = videoRef.current;

    if (!video) {
      return;
    }

    try {
      onPhoto(
        toPhoto({
          source: video,
          width: video.videoWidth,
          height: video.videoHeight,
        }),
      );
    } catch {
      onFailure(
        textKey(
          "The photo couldn't be taken. Try again, or choose a picture instead.",
        ),
      );
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <video
        ref={videoRef}
        aria-label={t("Camera")}
        autoPlay
        muted
        playsInline
        className="aspect-video max-h-[45dvh] w-full rounded-lg bg-foreground object-contain"
        onLoadedData={() => setIsReady(true)}
      />
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center">
        <Button
          autoFocus
          focusableWhenDisabled
          disabled={!isReady}
          onClick={takePhoto}
        >
          {isReady ? t("Take the photo") : textKey("Starting the camera…")}
        </Button>
        <Button variant="outline" {...singlePress(onClose)}>
          {t("Close the camera")}
        </Button>
      </div>
    </div>
  );
}
