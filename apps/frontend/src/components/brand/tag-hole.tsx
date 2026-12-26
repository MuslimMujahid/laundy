import { cn } from "@/lib/utils/cn";

/** Where the string goes through a bag tag. */
export function TagHole({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute size-6.5 rounded-full border-2 border-tag-line bg-background",
        className,
      )}
    />
  );
}
