import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { CameraIcon, ImageIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { ReasonField, reasonSchema } from "@/components/tickets/reason-field";
import { Button } from "@/components/ui/button";
import {
  FieldDescription,
  FieldError,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup } from "@/components/ui/radio-group";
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

const missingPhotoSchema = reasonSchema("Write down why there is no photo.");

/** What can be sent, or else what is still missing. */
export function readEvidence({
  method,
  photo,
  missingPhotoReason,
}: EvidenceDraft):
  | { evidence: PaymentEvidence; missing: null }
  | { evidence: null; missing: string } {
  if (method === null) {
    return { evidence: null, missing: "Choose how the customer paid first." };
  }

  if (method === "cash") {
    return { evidence: { method }, missing: null };
  }

  if (photo !== null) {
    return { evidence: { method, photo }, missing: null };
  }

  if (missingPhotoReason === null) {
    return { evidence: null, missing: "Add the photo first." };
  }

  const reason = missingPhotoSchema.safeParse(missingPhotoReason);

  return reason.success
    ? { evidence: { method, missingPhotoReason: reason.data }, missing: null }
    : {
        evidence: null,
        missing: reason.error.issues[0]?.message ?? "Check the reason first.",
      };
}

type PaymentEvidenceFieldsProps = {
  draft: EvidenceDraft;
  /** While the payment is being sent. */
  isLocked: boolean;
  onChange: (change: Partial<EvidenceDraft>) => void;
};

/** How the customer paid, and the photo that shows it. */
export function PaymentEvidenceFields({
  draft,
  isLocked,
  onChange,
}: PaymentEvidenceFieldsProps) {
  const { method } = draft;

  return (
    <>
      <MethodPicker
        method={method}
        isLocked={isLocked}
        onChange={(chosen) => onChange({ method: chosen })}
      />
      {method === null || method === "cash" ? null : (
        <PhotoFields draft={draft} isLocked={isLocked} onChange={onChange} />
      )}
    </>
  );
}

type MethodPickerProps = {
  method: PaymentMethod | null;
  isLocked: boolean;
  onChange: (method: PaymentMethod) => void;
};

function MethodPicker({ method, isLocked, onChange }: MethodPickerProps) {
  const id = useId();
  const groupRef = useRef<HTMLDivElement>(null);

  // The button that opened this is gone, and radio buttons ignore `autoFocus`.
  useLayoutEffect(() => {
    const radios = groupRef.current;

    (
      radios?.querySelector<HTMLElement>("[role=radio][aria-checked=true]") ??
      radios?.querySelector<HTMLElement>("[role=radio]")
    )?.focus();
  }, []);

  return (
    <FieldSet>
      <FieldLegend id={id} variant="label">
        How did the customer pay?
      </FieldLegend>
      <RadioGroup
        ref={groupRef}
        aria-labelledby={id}
        className="grid-cols-3"
        disabled={isLocked}
        value={method}
        onValueChange={(chosen) => onChange(chosen as PaymentMethod)}
      >
        {PAYMENT_METHODS.map((value) => (
          <RadioPrimitive.Root
            key={value}
            value={value}
            className="flex h-14 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-input bg-card px-2 text-lg font-semibold select-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-disabled:cursor-default"
          >
            {METHOD_LABELS[value]}
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
    </FieldSet>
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
      setFailure("This picture can't be read. Choose a JPEG or PNG.");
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
            label="Why is there no photo?"
            hint="Such as a broken camera. The owner can read this. Leave out customer details."
            autoFocus={focused === "reason"}
            value={missingPhotoReason}
            errors={
              isTooLong ? [{ message: "Use at most 200 characters" }] : []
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
            Add a photo after all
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
          Take a photo
        </Button>
        <Button variant="outline" onClick={() => inputRef.current?.click()}>
          <ImageIcon aria-hidden="true" />
          Choose a picture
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
          No photo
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
          Photo of the customer&apos;s screen
        </p>
        <FieldDescription id={hintId} className="mt-1 text-base">
          Check the amount, the shop&apos;s name and the time on it.
        </FieldDescription>
      </div>
      {content()}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Picture from this device"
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
        Use another photo
      </Button>
    </div>
  );
}
