import { useState } from "react";

type OpenForm = {
  id: string;
  /** What had been saved when it was opened. */
  after: object | null;
};

/**
 * Which form of a section is open. It closes once this page's own change went
 * through. A colleague's change must not throw away what is being typed.
 */
export function useOpenForm(saved: object | null) {
  const [form, setForm] = useState<OpenForm | null>(null);
  const [closedForm, setClosedForm] = useState<string | null>(null);
  const isDone = saved !== null && saved !== form?.after;
  const openForm = isDone ? null : (form?.id ?? null);

  return {
    openForm,
    /** The form that was left without saving. Its button gets the focus back. */
    closedForm,
    setOpenForm: (id: string | null) => {
      setClosedForm(id === null ? openForm : null);
      setForm(id === null ? null : { id, after: saved });
    },
  };
}
