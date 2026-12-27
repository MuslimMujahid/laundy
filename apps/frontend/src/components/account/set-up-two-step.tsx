import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Panel } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import { isOutcomeUnknown, toApiError } from "@/lib/services/api/api";
import { WrongCodeError } from "@/lib/services/api/auth/auth.api";
import type { SecondFactorSetUp } from "@/lib/services/api/second-factor/second-factor.api";
import {
  useConfirmSecondFactor,
  useSetUpSecondFactor,
} from "@/lib/services/api/second-factor/second-factor.queries";
import { appCodeSchema, WRONG_APP_CODE } from "./code-schema";

type SetUpTwoStepProps = {
  /** Whether it just took the place of something that had the focus. */
  startsFocused?: boolean;
  onDone: () => void;
};

/** Asks for the password, then shows what the app needs, once. */
export function SetUpTwoStep({
  startsFocused = false,
  onDone,
}: SetUpTwoStepProps) {
  const [shown, setShown] = useState<SecondFactorSetUp | null>(null);

  return shown ? (
    <ConfirmApp shown={shown} onDone={onDone} />
  ) : (
    <Panel className="lg:p-8">
      <PasswordForm startsFocused={startsFocused} onAccepted={setShown} />
    </Panel>
  );
}

type PasswordFormProps = {
  startsFocused: boolean;
  onAccepted: (shown: SecondFactorSetUp) => void;
};

function PasswordForm({ startsFocused, onAccepted }: PasswordFormProps) {
  const setUp = useSetUpSecondFactor();

  const form = useAppForm({
    defaultValues: { password: "" },
    validators: {
      onSubmit: z.object({
        password: z.string().min(1, textKey("Enter your password")),
      }),
    },
    onSubmit: async ({ value }) => {
      try {
        onAccepted((await setUp.mutateAsync(value.password)).data);
      } catch {
        // `setUp.error` shows it.
      }
    },
  });

  return (
    <form
      noValidate
      aria-label={t("Start two-step sign-in")}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <p>
          {t(
            "With this on, signing in takes your password and a code from your phone. Nobody can then get in with only your password, and you can work from outside the shop. You need an authenticator app on your phone, such as Google Authenticator, and something to write on.",
          )}
        </p>
        <div className="sm:max-w-100">
          <form.Field name="password">
            {(field) => (
              <TextField
                autoFocus={startsFocused}
                id="two-step-password"
                type="password"
                autoComplete="current-password"
                label={t("Your password")}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>

        {setUp.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              {isOutcomeUnknown(setUp.error)
                ? t(
                    "The server's answer didn't arrive. Nothing is on yet, so try again.",
                  )
                : toApiError(setUp.error, t("Please try again")).message}
            </AlertDescription>
          </Alert>
        ) : null}

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="submit"
              className="sm:self-start"
              focusableWhenDisabled
              disabled={isSubmitting}
            >
              {isSubmitting ? t("Checking…") : t("Continue")}
            </Button>
          )}
        </form.Subscribe>
      </FieldGroup>
    </form>
  );
}

const confirmSchema = z.object({
  hasSavedCodes: z
    .boolean()
    .refine(
      Boolean,
      textKey("Write the codes down first, then confirm it here"),
    ),
  code: appCodeSchema,
});

type ConfirmAppProps = Pick<SetUpTwoStepProps, "onDone"> & {
  shown: SecondFactorSetUp;
};

function ConfirmApp({
  shown: { uri, recoveryCodes },
  onDone,
}: ConfirmAppProps) {
  const confirmCode = useConfirmSecondFactor();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => ref.current?.focus(), []);

  const form = useAppForm({
    defaultValues: { hasSavedCodes: false, code: "" },
    validators: { onSubmit: confirmSchema },
    onSubmit: async ({ value }) => {
      try {
        const { code } = confirmSchema.parse(value);

        await confirmCode.mutateAsync(code);
        onDone();
      } catch {
        // `confirmCode.error` shows it.
      }
    },
  });

  return (
    <div
      ref={ref}
      role="group"
      aria-label={t("Set up your phone")}
      tabIndex={-1}
      className="flex flex-col gap-5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <Alert>
        <AlertTitle>{t("It isn't on yet")}</AlertTitle>
        <AlertDescription>
          {t(
            "Do all three steps. What you see here is shown only now, and only you should see it.",
          )}
        </AlertDescription>
      </Alert>

      <Panel className="gap-6 lg:p-8">
        <section
          aria-labelledby="scan"
          className="flex flex-col gap-5 sm:flex-row sm:justify-between sm:gap-8"
        >
          <div className="flex flex-col gap-3">
            <h2 id="scan" className="text-xl font-bold">
              {t("1. Add Laundy to your authenticator app")}
            </h2>
            <p>
              {t(
                "Scan this picture with the app. If you can't scan it, choose to enter a key in the app, and type this one:",
              )}
            </p>
            <code className="font-sans font-semibold break-words">
              {readableSecret(uri)}
            </code>
          </div>
          <QRCodeSVG
            value={uri}
            size={232}
            marginSize={4}
            title={t("Picture to scan with an authenticator app")}
            className="shrink-0 rounded-lg border"
          />
        </section>

        <section
          aria-labelledby="recovery"
          className="flex flex-col gap-3 border-t pt-6"
        >
          <h2 id="recovery" className="text-xl font-bold">
            {t("2. Write down your recovery codes")}
          </h2>
          <p>
            {t(
              "If you lose your phone, each of these lets you sign in once. Keep them on paper in a safe place, not at the counter.",
            )}
          </p>
          <ul className="gap-x-12 self-start columns-2 font-semibold">
            {recoveryCodes.map((code) => (
              <li key={code} className="py-1">
                {code}
              </li>
            ))}
          </ul>
        </section>

        <form
          noValidate
          aria-labelledby="confirm"
          className="border-t pt-6"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup>
            <h2 id="confirm" className="text-xl font-bold">
              {t("3. Try it out")}
            </h2>
            <form.Field name="hasSavedCodes">
              {(field) => {
                const { errors } = field.state.meta;
                const hasError = errors.length > 0;

                return (
                  <div className="flex flex-col gap-2">
                    <Field orientation="horizontal" data-invalid={hasError}>
                      <Checkbox
                        id="has-saved-codes"
                        checked={field.state.value}
                        aria-invalid={hasError}
                        aria-describedby={
                          hasError ? "has-saved-codes-error" : undefined
                        }
                        onCheckedChange={field.handleChange}
                      />
                      <FieldLabel htmlFor="has-saved-codes">
                        {t("I have written down the recovery codes")}
                      </FieldLabel>
                    </Field>
                    <FieldError id="has-saved-codes-error" errors={errors} />
                  </div>
                );
              }}
            </form.Field>
            <div className="sm:max-w-100">
              <form.Field name="code">
                {(field) => (
                  <TextField
                    id="two-step-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    label={t("Code from your app")}
                    hint={t("The 6 digits that the app shows for Laundy now.")}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            </div>

            {confirmCode.isError ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {toMessage(confirmCode.error)}
                </AlertDescription>
              </Alert>
            ) : null}

            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  type="submit"
                  className="sm:self-start"
                  focusableWhenDisabled
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? t("Checking…")
                    : t("Turn on two-step sign-in")}
                </Button>
              )}
            </form.Subscribe>
          </FieldGroup>
        </form>
      </Panel>
    </div>
  );
}

/** In groups of four, which are easier to type over. */
function readableSecret(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";

  return secret.match(/.{1,4}/g)?.join(" ") ?? "";
}

function toMessage(error: Error): string {
  if (error instanceof WrongCodeError) {
    return t(WRONG_APP_CODE);
  }

  // If it is on after all, this session is over and trying again says so.
  return isOutcomeUnknown(error)
    ? t(
        "The server's answer didn't arrive. Check the connection, then try again. If you are asked to sign in, use a code from the app.",
      )
    : toApiError(error, t("Please try again")).message;
}
