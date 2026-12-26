import { cn } from "@/lib/utils/cn";

/** The yellow tag of the logo. Decoration: the name is always beside it. */
export function TagMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 34 24"
      className={cn("h-6 w-auto fill-tag", className)}
    >
      <path
        fillRule="evenodd"
        d="M9 0H34V24H9L0 15V9ZM9.5 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7Z"
      />
    </svg>
  );
}

/** The logo with the name of the app, for a petrol surface. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-3 text-xl font-bold tracking-tight">
      <TagMark />
      laundy
    </span>
  );
}
