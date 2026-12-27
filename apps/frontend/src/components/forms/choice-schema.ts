import { z } from "zod";
import type { PlainText } from "@/lib/i18n";

/** One of these values. Null until one is chosen, which is an error. */
export function choiceSchema<Value extends string>(
  values: readonly Value[],
  missing: PlainText,
) {
  return z
    .enum(values, { error: missing })
    .nullable()
    .transform((value, context) => {
      if (value === null) {
        context.addIssue({ code: "custom", message: missing });

        return z.NEVER;
      }

      return value;
    });
}
