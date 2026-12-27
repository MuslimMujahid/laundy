import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { TextField } from "@/components/forms/text-field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import { RolesField } from "./roles-field";
import { rolesSchema } from "./staff-roles";

const addStaffSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, textKey("Enter their name"))
    .max(100, textKey("Use at most 100 characters")),
  // The browser already leaves out spaces around an email address.
  email: z
    .email(textKey("Enter an email address"))
    .max(254, textKey("Use at most 254 characters")),
  roles: rolesSchema,
});

export type AddStaffInput = z.infer<typeof addStaffSchema>;

type AddStaffFormProps = FormFrameProps & {
  onSubmit: (values: AddStaffInput) => Promise<void>;
};

export function AddStaffForm({ onSubmit, ...frame }: AddStaffFormProps) {
  const form = useAppForm({
    defaultValues: { name: "", email: "", roles: [] as StaffRole[] },
    validators: { onSubmit: addStaffSchema },
    onSubmit: ({ value }) => onSubmit(addStaffSchema.parse(value)),
  });

  return (
    <FormFrame
      title={t("Add someone")}
      submitLabel={t("Add")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            id="staff-name"
            label={t("Name")}
            hint={t(
              "Shown next to everything they record. It can't be changed later.",
            )}
            autoFocus
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="email">
        {(field) => (
          <TextField
            id="staff-email"
            type="email"
            label={t("Email address")}
            hint={t("They sign in with it. Laundy doesn't send them anything.")}
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="roles">
        {(field) => (
          <RolesField
            id="staff-roles"
            value={field.state.value}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    </FormFrame>
  );
}
