import { z } from "zod";

/** One of these values. Null until one is chosen, which is an error. */
export function choiceSchema<Value extends string>(
  values: readonly Value[],
  missing: string,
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
