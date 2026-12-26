import * as React from "react";
import { cn } from "@/lib/utils/cn";

/** Grows with its text where the browser can. `rows` is its smallest size. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content w-full min-w-0 rounded-lg border-[1.5px] border-input bg-card px-4 py-2.5 text-lg outline-none placeholder:text-muted-foreground read-only:border-border read-only:bg-muted read-only:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:border-border disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
