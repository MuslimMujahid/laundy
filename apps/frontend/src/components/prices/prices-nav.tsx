import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

const PAGES = [
  { to: "/prices", label: "Services" },
  { to: "/prices/promos", label: "Promos" },
] as const;

type PricesNavProps = { current: (typeof PAGES)[number]["to"] };

/** Between everything that decides what an order costs. */
export function PricesNav({ current }: PricesNavProps) {
  return (
    <nav aria-label="Prices">
      <ul className="flex flex-wrap gap-2">
        {PAGES.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              className={cn(
                buttonVariants({
                  variant: to === current ? "default" : "outline",
                }),
                "px-5",
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
