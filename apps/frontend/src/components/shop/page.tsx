import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

/** The space around a page. Its width is that of one column unless changed. */
export function Page({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex w-full max-w-243 flex-col gap-5 px-4 py-6 sm:px-6 lg:px-12 lg:py-10",
        className,
      )}
      {...props}
    />
  );
}

/** White paper on the shop floor. */
export function Panel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 rounded-lg bg-card p-4 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}
