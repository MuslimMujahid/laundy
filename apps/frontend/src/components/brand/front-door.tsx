import type { ReactNode } from "react";
import { TagMark } from "./wordmark";

type FrontDoorProps = {
  children: ReactNode;
};

/** What people see before they are in: the logo, and one form beside it. */
export function FrontDoor({ children }: FrontDoorProps) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div
        aria-hidden="true"
        className="flex items-center gap-4 bg-primary px-6 pt-12 pb-8 text-3xl font-bold tracking-tight text-primary-foreground lg:w-2/5 lg:max-w-140 lg:flex-col lg:items-start lg:justify-center lg:gap-6 lg:px-24 lg:py-0 lg:text-5xl"
      >
        <TagMark className="h-12 lg:h-36" />
        laundy
      </div>
      <main className="flex flex-1 justify-center px-4 py-8 lg:items-center">
        <div className="flex w-full max-w-100 flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}
