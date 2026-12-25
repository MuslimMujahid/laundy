import { SearchIcon } from "lucide-react";
import { useRef } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAppForm } from "@/lib/hooks/forms";

const ticketSearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Type at least 2 characters")
    .max(100, "Type at most 100 characters"),
});

type TicketSearchInput = z.infer<typeof ticketSearchSchema>;

type TicketSearchFormProps = {
  isSearching: boolean;
  onSearch: (query: string) => void;
  onClear: () => void;
};

const defaultValues: TicketSearchInput = { query: "" };

export function TicketSearchForm({
  isSearching,
  onSearch,
  onClear,
}: TicketSearchFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: ticketSearchSchema },
    onSubmit: ({ value }) => onSearch(ticketSearchSchema.parse(value).query),
  });

  return (
    <form
      role="search"
      aria-label="Tickets"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="query">
        {(field) => {
          const { errors } = field.state.meta;
          const hasError = errors.length > 0;

          return (
            <Field data-invalid={hasError}>
              <FieldLabel htmlFor="ticket-search">Find a ticket</FieldLabel>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  ref={inputRef}
                  id="ticket-search"
                  className="min-w-48 flex-1"
                  autoComplete="off"
                  value={field.state.value}
                  aria-invalid={hasError}
                  aria-describedby={
                    hasError
                      ? "ticket-search-hint ticket-search-error"
                      : "ticket-search-hint"
                  }
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <Button type="submit">
                  <SearchIcon data-icon="inline-start" />
                  Search
                </Button>
                {isSearching ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      form.reset();
                      onClear();
                      // This button disappears, and would take the focus along.
                      inputRef.current?.focus();
                    }}
                  >
                    Clear search
                  </Button>
                ) : null}
              </div>
              <FieldDescription id="ticket-search-hint">
                Part of a name, at least 4 digits of a phone number, or a whole
                reference
              </FieldDescription>
              <FieldError id="ticket-search-error" errors={errors} />
            </Field>
          );
        }}
      </form.Field>
    </form>
  );
}
