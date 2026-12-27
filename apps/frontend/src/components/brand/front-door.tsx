import type { ReactNode } from "react";
import { LanguageChoice } from "./language-choice";
import { showLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";
import { Logo } from "./logo";

/** Where the bubbles float. Only the first ones fit on a phone. */
const BUBBLES = [
  "top-6 right-8 size-14 lg:top-[8%] lg:right-[14%] lg:size-24",
  "right-24 bottom-4 size-6 lg:top-[21%] lg:right-[9%] lg:bottom-auto lg:size-12",
  "right-5 bottom-3 size-9 lg:right-[7%] lg:bottom-[30%] lg:size-16",
  "hidden lg:top-[14%] lg:left-[14%] lg:block lg:size-10",
  "hidden lg:bottom-[9%] lg:left-[8%] lg:block lg:size-32",
  "hidden lg:bottom-[6%] lg:left-[42%] lg:block lg:size-15",
];

type FrontDoorProps = {
  children: ReactNode;
};

/** What people see before they are in: the logo, and one form beside it. */
export function FrontDoor({ children }: FrontDoorProps) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <div
        aria-hidden="true"
        className="surface-butter relative overflow-hidden px-6 py-8 lg:flex lg:w-2/5 lg:max-w-140 lg:items-center lg:justify-center lg:py-0"
      >
        {BUBBLES.map((place) => (
          <span key={place} className={cn("bubble absolute", place)} />
        ))}
        <Logo surface="butter" className="relative h-20 lg:h-auto lg:w-3/5" />
      </div>
      <main className="flex flex-1 justify-center px-4 py-8 lg:items-center">
        <div className="flex w-full max-w-100 flex-col gap-6">
          {children}
          {/* Only for this browser. An account has its own. */}
          <LanguageChoice onChoose={showLanguage} className="mt-2" />
        </div>
      </main>
    </div>
  );
}
