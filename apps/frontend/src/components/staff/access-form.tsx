import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import { RolesField } from "./roles-field";
import { rolesSchema } from "./staff-roles";

type AccessFormProps = FormFrameProps & {
  name: string;
  /** What they do now. */
  roles: StaffRole[];
  onSubmit: (roles: StaffRole[]) => Promise<void>;
};

export function AccessForm({
  name,
  roles,
  onSubmit,
  ...frame
}: AccessFormProps) {
  const schema = z.object({
    roles: rolesSchema.refine(
      (chosen) =>
        chosen.length !== roles.length ||
        chosen.some((role) => !roles.includes(role)),
      textKey("This is what they do already. Change something, or cancel"),
    ),
  });

  const form = useAppForm({
    defaultValues: { roles },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit(value.roles),
  });

  return (
    <FormFrame
      title={t("Change access of {name}", { name })}
      submitLabel={t("Save access")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="roles">
        {(field) => (
          <RolesField
            startsFocused
            id="access-roles"
            value={field.state.value}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    </FormFrame>
  );
}
