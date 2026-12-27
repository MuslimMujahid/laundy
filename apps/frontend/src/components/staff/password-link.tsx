import { useRef, useState } from "react";
import { Panel } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import type { PasswordLink } from "@/lib/services/api/staff/staff.api";
import { formatShopTime } from "@/lib/utils/shop-time";

type PasswordLinkNoticeProps = {
  /** Identifies the person on the page. */
  id: string;
  name: string;
  link: PasswordLink;
  timeZone: string;
  onDone: () => void;
};

/** The only time that anyone sees the link. */
export function PasswordLinkNotice({
  id,
  name,
  link: { token, expiresAt },
  timeZone,
  onDone,
}: PasswordLinkNoticeProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  // The part after # is never sent to a server, so it can't end up in a log.
  const address = `${window.location.origin}/set-password#token=${token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied("yes");
    } catch {
      // Selects it too, so that copying by hand takes one key press.
      inputRef.current?.focus();
      setCopied("failed");
    }
  }

  return (
    <Panel role="group" aria-labelledby={`${id}-link-title`}>
      <h3 id={`${id}-link-title`} className="text-xl font-bold">
        {t("Password link for {name}", { name })}
      </h3>
      <Field>
        <FieldLabel htmlFor={`${id}-link`}>{t("Link")}</FieldLabel>
        <Input
          ref={inputRef}
          autoFocus
          readOnly
          id={`${id}-link`}
          value={address}
          aria-describedby={`${id}-link-hint`}
          onFocus={(event) => event.target.select()}
        />
        <FieldDescription id={`${id}-link-hint`}>
          {t(
            "Give it only to {name}, who chooses a password with it. It works once, until {time}. It can't be shown again, but you can always make a new one.",
            { name, time: formatShopTime(expiresAt, timeZone) },
          )}
        </FieldDescription>
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button onClick={() => void copy()}>{t("Copy link")}</Button>
        <Button variant="outline" onClick={onDone}>
          {t("Done")}
        </Button>
        <p role="status">
          {copied === "yes" ? t("Copied.") : null}
          {copied === "failed"
            ? t("Couldn't copy it. The link is selected, so copy it yourself.")
            : null}
        </p>
      </div>
    </Panel>
  );
}

/** A lost link may exist, but nobody has it, so a new one is always safe. */
export function PasswordLinkFailure({ message }: { message: string | null }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("There is no link to pass on")}</AlertTitle>
      <AlertDescription>
        {message ??
          t(
            "The server's answer didn't arrive. Make a link again. Earlier ones stop working.",
          )}
      </AlertDescription>
    </Alert>
  );
}
