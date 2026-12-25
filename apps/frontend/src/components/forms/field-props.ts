/** What a field gets from the form around it. */
export type FieldProps = {
  id: string;
  value: string;
  errors: ({ message?: string } | undefined)[];
  onBlur: () => void;
  onChange: (value: string) => void;
};

/** For `aria-describedby`, without the elements that aren't on the page. */
export const describedBy = (...ids: (string | false)[]) =>
  ids.filter(Boolean).join(" ") || undefined;
