import { CameraIcon, ImageIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ButtonChoice } from "@/components/forms/button-choice";
import { singlePress } from "@/components/forms/single-press";
import { ReasonField, reasonSchema } from "@/components/tickets/reason-field";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldError } from "@/components/ui/field";
import { t, textKey } from "@/lib/i18n";
import {
  PAYMENT_METHODS,
  type PaymentEvidence,
  type PaymentMethod,
} from "@/lib/services/api/tickets/tickets.api";
import { readPicture } from "@/lib/utils/photo";
import { Camera } from "./camera";
import { METHOD_LABELS } from "./payment-labels";
import { PhotoImage } from "./payment-photo";

/** What staff have filled in so far. Only ever in this page's memory. */
export type EvidenceDraft = {
  method: PaymentMethod | null;
  /** A JPEG in Base64. */
  photo: string | null;
  /** Why there is no photo. Null until staff say that there is none. */
  missingPhotoReason: string | null;
};

export const NO_EVIDENCE: EvidenceDraft = {
  method: null,
  photo: null,
  missingPhotoReason: null,
};

const missingPhotoSchema = reasonSchema(
  textKey("Write down why there is no photo."),
);

/** What can be sent, or else what is still missing, as the English text. */
export function readEvidence({
  method,
  photo,
  missingPhotoReason,
}: EvidenceDraft):
  | { evidence: PaymentEvidence; missing: null }
  | { evidence: null; missing: string } {
  if (method === null) {
    return {
      evidence: null,
      missing: textKey("Choose how the customer paid first."),
    };
  }

  if (method === "cash") {
    return { evidence: { method }, missing: null };
  }

  if (photo !== null) {
    return { evidence: { method, photo }, missing: null };
  }

  if (missingPhotoReason === null) {
    return { evidence: null, missing: textKey("Add the photo first.") };
  }

  const reason = missingPhotoSchema.safeParse(missingPhotoReason);

  return reason.success
    ? { evidence: { method, missingPhotoReason: reason.data }, missing: null }
    : {
        evidence: null,
        missing:
          reason.error.issues[0]?.message ?? textKey("Check the reason first."),
      };
}

type PaymentEvidenceFieldsProps = {
  draft: EvidenceDraft;
  /** While the payment is being sent. */
  isLocked: boolean;
  /** For when the button that opened this is gone. */
  startsFocused?: boolean;
  onChange: (change: Partial<EvidenceDraft>) => void;
};

/** How the customer paid, and the photo that shows it. */
export function PaymentEvidenceFields({
  draft,
  isLocked,
  startsFocused,
  onChange,
}: PaymentEvidenceFieldsProps) {
  const { method } = draft;

  return (
    <>
      <ButtonChoice
        legend={t("How did the customer pay?")}
        options={PAYMENT_METHODS.map((value) => ({
          value,
          label: METHOD_LABELS[value](),
        }))}
        value={method}
        startsFocused={startsFocused}
        isLocked={isLocked}
        onChange={(chosen) => onChange({ method: chosen })}
      />
      {method === null || method === "cash" ? null : (
        <PhotoFields draft={draft} isLocked={isLocked} onChange={onChange} />
      )}
    </>
  );
}

function PhotoFields({
  draft,
  isLocked,
  onChange,
}: PaymentEvidenceFieldsProps) {
  const { photo, missingPhotoReason } = draft;
  const id = useId();
  const titleId = `${id}-title`;
  const hintId = `${id}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const isOnPage = useRef(true);

  /**
   * What takes the place of a button that was pressed here. Nothing at first,
   * so that choosing a method doesn't move the focus away from it.
   */
  const [focused, setFocused] = useState<
    "camera" | "no-photo" | "photo" | "reason" | null
  >(null);

  useEffect(() => {
    isOnPage.current = true;

    return () => {
      isOnPage.current = false;
    };
  }, []);

  function setPhoto(jpeg: string | null) {
    setFocused(jpeg === null ? "camera" : "photo");
    onChange({ photo: jpeg, missingPhotoReason: null });
  }

  async function readFile(file: File) {
    setFailure(null);

    const jpeg = await readPicture(file).catch(() => null);

    // Staff may have cancelled while the picture was read.
    if (!isOnPage.current) {
      return;
    }

    if (jpeg === null) {
      setFailure(textKey("This picture can't be read. Choose a JPEG or PNG."));
    } else {
      setPhoto(jpeg);
    }
  }

  const content = () => {
    if (photo !== null) {
      return (
        <PhotoPreview
          jpeg={photo}
          isLocked={isLocked}
          startsFocused={focused === "photo"}
          onDiscard={() => setPhoto(null)}
        />
      );
    }

    if (missingPhotoReason !== null) {
      const isTooLong =
        missingPhotoReason.trim() !== "" &&
        !missingPhotoSchema.safeParse(missingPhotoReason).success;

      return (
        <div className="flex flex-col items-start gap-4">
          <ReasonField
            id={`${id}-reason`}
            label={t("Why is there no photo?")}
            hint={t(
              "Such as a broken camera. The owner can read this. Leave out customer details.",
            )}
            autoFocus={focused === "reason"}
            value={missingPhotoReason}
            errors={
              isTooLong
                ? [{ message: textKey("Use at most 200 characters") }]
                : []
            }
            onBlur={() => undefined}
            onChange={(reason) => onChange({ missingPhotoReason: reason })}
          />
          <Button
            variant="outline"
            focusableWhenDisabled
            disabled={isLocked}
            {...singlePress(() => {
              setFocused("no-photo");
              onChange({ missingPhotoReason: null });
            })}
          >
            {t("Add a photo after all")}
          </Button>
        </div>
      );
    }

    if (isCameraOpen) {
      return (
        <Camera
          onPhoto={(jpeg) => {
            setIsCameraOpen(false);
            setPhoto(jpeg);
          }}
          onClose={() => {
            setIsCameraOpen(false);
            setFocused("camera");
          }}
          onFailure={(message) => {
            setIsCameraOpen(false);
            setFocused("camera");
            setFailure(message);
          }}
        />
      );
    }

    return (
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:flex-wrap">
        <Button
          variant="outline"
          autoFocus={focused === "camera"}
          {...singlePress(() => {
            setFailure(null);
            setIsCameraOpen(true);
          })}
        >
          <CameraIcon aria-hidden="true" />
          {t("Take a photo")}
        </Button>
        <Button variant="outline" onClick={() => inputRef.current?.click()}>
          <ImageIcon aria-hidden="true" />
          {t("Choose a picture")}
        </Button>
        <Button
          variant="outline"
          autoFocus={focused === "no-photo"}
          {...singlePress(() => {
            setFailure(null);
            setFocused("reason");
            onChange({ missingPhotoReason: "" });
          })}
        >
          {t("No photo")}
        </Button>
      </div>
    );
  };

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-describedby={hintId}
      className="flex flex-col gap-4"
    >
      <div>
        <p id={titleId} className="font-semibold">
          {t("Photo of the customer's screen")}
        </p>
        <FieldDescription id={hintId} className="mt-1 text-base">
          {t("Check the amount, the shop's name and the time on it.")}
        </FieldDescription>
      </div>
      {content()}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label={t("Picture from this device")}
        hidden
        onChange={({ target }) => {
          const [file] = target.files ?? [];

          // So that choosing the same file again counts as a change.
          target.value = "";

          if (file) {
            void readFile(file);
          }
        }}
      />
      <FieldError errors={failure ? [{ message: failure }] : []} />
    </div>
  );
}

type PhotoPreviewProps = {
  jpeg: string;
  isLocked: boolean;
  /** Whether it was just taken, and not there from before. */
  startsFocused: boolean;
  onDiscard: () => void;
};

function PhotoPreview({
  jpeg,
  isLocked,
  startsFocused,
  onDiscard,
}: PhotoPreviewProps) {
  const previewRef = useRef<HTMLDivElement>(null);

  // Staff look at the photo first. No button gets the focus, so that a second
  // press of Enter does nothing.
  useLayoutEffect(() => {
    if (startsFocused) {
      previewRef.current?.focus();
    }
  }, [startsFocused]);

  return (
    <div className="flex flex-col items-start gap-3">
      <div
        ref={previewRef}
        tabIndex={-1}
        className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <PhotoImage jpeg={jpeg} className="max-h-[50dvh]" />
      </div>
      <Button
        variant="outline"
        focusableWhenDisabled
        disabled={isLocked}
        {...singlePress(onDiscard)}
      >
        {t("Use another photo")}
      </Button>
    </div>
  );
}
