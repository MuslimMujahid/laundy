import { useNavigate } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function TicketLookup() {
  const navigate = useNavigate();
  const [reference, setReference] = useState("");

  return (
    <form
      role="search"
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        const trimmed = reference.trim().toUpperCase();

        if (trimmed) {
          setReference("");

          void navigate({
            to: "/tickets/$reference",
            params: { reference: trimmed },
          });
        }
      }}
    >
      <FieldLabel htmlFor="ticket-reference" className="sr-only">
        Ticket reference
      </FieldLabel>
      <Input
        id="ticket-reference"
        className="w-36"
        placeholder="W-0001"
        // A name or phone number must not end up in the page address.
        pattern="\s*[A-Za-z][A-Za-z0-9]*-[0-9]+\s*"
        title="A whole reference, such as W-0001"
        autoComplete="off"
        value={reference}
        onChange={(event) => setReference(event.target.value)}
      />
      <Button type="submit" variant="outline">
        <SearchIcon data-icon="inline-start" />
        Find
      </Button>
    </form>
  );
}
