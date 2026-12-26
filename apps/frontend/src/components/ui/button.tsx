import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const PAPER_DISABLED =
  "disabled:border-transparent disabled:bg-border disabled:text-muted-foreground aria-disabled:border-transparent aria-disabled:bg-border aria-disabled:text-muted-foreground";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-transparent text-base font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: `bg-primary text-primary-foreground hover:bg-primary-light ${PAPER_DISABLED}`,
        outline: `border-input bg-card text-foreground hover:bg-accent aria-expanded:bg-accent ${PAPER_DISABLED}`,
        /** The next step on a petrol surface. */
        tag: `bg-tag text-foreground hover:bg-tag-open ${PAPER_DISABLED}`,
        /** Anything else on a petrol surface. */
        "on-primary":
          "border-on-primary-muted text-primary-foreground hover:bg-primary-light disabled:border-transparent disabled:bg-primary-light disabled:text-on-primary-muted aria-disabled:border-transparent aria-disabled:bg-primary-light aria-disabled:text-on-primary-muted",
        destructive: `bg-destructive text-white hover:bg-destructive/90 ${PAPER_DISABLED}`,
        link: "text-current underline-offset-4 hover:underline disabled:opacity-60 aria-disabled:opacity-60",
      },
      size: {
        default: "h-11 gap-2 px-5",
        lg: "h-14 gap-2 px-6 text-lg",
        inline: "h-auto gap-1.5 rounded-sm px-0 py-1",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
