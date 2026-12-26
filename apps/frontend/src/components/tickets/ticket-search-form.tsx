import { useNavigate, useRouterState } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { useEffect } from "react";
import { z } from "zod";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAppForm } from "@/lib/hooks/forms";
import { useTicketSearch } from "@/lib/hooks/use-ticket-search";
import { cn } from "@/lib/utils/cn";

/** For moving the focus here from anywhere on the page. */
export const SEARCH_FIELD_ID = "ticket-search";

const ticketSearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Type at least 2 characters")
    .max(100, "Type at most 100 characters"),
});

type TicketSearchInput = z.infer<typeof ticketSearchSchema>;

/** Only this may go into the address. A name or phone number never does. */
const WHOLE_REFERENCE = /^[A-Za-z][A-Za-z0-9]*-\d+$/;

const defaultValues: TicketSearchInput = { query: "" };

type TicketSearchFormProps = {
  membershipId: string;
  className?: string;
};

/** The one place to look for a ticket. A whole reference also opens it. */
export function TicketSearchForm({
  membershipId,
  className,
}: TicketSearchFormProps) {
  const { text, setText } = useTicketSearch(membershipId);
  const navigate = useNavigate();

  const pathname = useRouterState({
    select: ({ location }) => location.pathname,
  });

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: ticketSearchSchema },
    onSubmit: ({ value }) => {
      const { query } = ticketSearchSchema.parse(value);

      setText(query);

      if (WHOLE_REFERENCE.test(query)) {
        void navigate({
          to: "/tickets/$reference",
          params: { reference: query.toUpperCase() },
          search: true,
        });
      } else if (!pathname.startsWith("/tickets")) {
        void navigate({ to: "/tickets" });
      }
    },
  });

  // The results can also be cleared from the list, or on another page.
  useEffect(() => {
    form.reset({ query: text ?? "" });
  }, [form, text]);

  return (
    <form
      role="search"
      aria-label="Tickets"
      noValidate
      className={cn("relative", className)}
      onSubmit={(event) => {
        event.preventDefault();

        if (text !== null && form.state.values.query.trim() === "") {
          setText(null);
        } else {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name="query">
        {(field) => {
          const { errors } = field.state.meta;
          const hasError = errors.length > 0;

          return (
            <>
              <FieldLabel htmlFor={SEARCH_FIELD_ID} className="sr-only">
                Find a ticket
              </FieldLabel>
              <button
                type="submit"
                aria-label="Search"
                className="absolute inset-y-0 left-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring lg:text-on-primary-muted"
              >
                <SearchIcon aria-hidden="true" className="size-4.5" />
              </button>
              <Input
                id={SEARCH_FIELD_ID}
                // Not type="search", which has its own button to clear it.
                className="h-11 pl-11 text-base lg:border-transparent lg:bg-primary-light lg:text-primary-foreground lg:placeholder:text-on-primary-muted"
                placeholder="Ticket number, name or phone"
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
              <p id="ticket-search-hint" className="sr-only">
                Part of a name, at least 4 digits of a phone number, or a whole
                ticket number
              </p>
              <FieldError
                id="ticket-search-error"
                errors={errors}
                className="mt-2 lg:absolute lg:top-full lg:left-0 lg:z-30 lg:rounded-lg lg:bg-card lg:px-4 lg:py-3 lg:shadow-lg"
              />
            </>
          );
        }}
      </form.Field>
    </form>
  );
}
