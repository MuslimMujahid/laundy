import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { Logo } from "./logo";

/** Where each bubble starts behind the soap, how big it gets, and when. */
const BUBBLES = [
  "left-[6%] w-[13%] [--rise-delay:-0.4s]",
  "left-[24%] w-[8%] [--rise-delay:-2.3s]",
  "left-[38%] w-[17%] [--rise-delay:-1.3s]",
  "left-[59%] w-[9%] [--rise-delay:-2.9s]",
  "left-[72%] w-[12%] [--rise-delay:-1.9s]",
];

type LoadingProps = {
  /** What is on its way, such as "Loading tickets…". */
  children: ReactNode;
  /** The whole app is on its way, and not only a part of a page. */
  isWholePage?: boolean;
  className?: string;
};

/** The logo in its bubbles, until there is something to show. */
export function Loading({
  children,
  isWholePage = false,
  className,
}: LoadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center motion-safe:animate-appear",
        isWholePage ? "flex-1 gap-6 px-4 pt-24 pb-16" : "gap-4 pt-16 pb-8",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn("relative", isWholePage ? "w-56 sm:w-72" : "w-32")}
      >
        {BUBBLES.map((bubble) => (
          <span
            key={bubble}
            className={cn(
              "bubble-blue absolute top-[14%] aspect-square motion-safe:animate-rise motion-reduce:hidden",
              bubble,
            )}
          />
        ))}
        <Logo
          className="relative w-full motion-safe:animate-bob"
          bubbleClassName="origin-center [transform-box:fill-box] motion-safe:animate-swell"
        />
      </div>
      <p
        aria-busy="true"
        className={cn(isWholePage && "text-lg text-muted-foreground")}
      >
        {children}
      </p>
    </div>
  );
}
