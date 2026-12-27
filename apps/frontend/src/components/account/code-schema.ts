import { z } from "zod";
import { textKey } from "@/lib/i18n";

const withoutSpaces = (text: string) => text.replace(/\s/g, "");

export const appCodeSchema = z
  .string()
  .transform(withoutSpaces)
  .pipe(
    z
      .string()
      .regex(/^\d{6}$/, textKey("Enter the 6 digits that the app shows")),
  );

export const recoveryCodeSchema = z
  .string()
  .transform(withoutSpaces)
  .pipe(z.string().min(1, textKey("Enter one of your recovery codes")));

export const WRONG_APP_CODE = textKey(
  "This code isn't right. Enter the newest one, and check that the time on your phone is right.",
);
