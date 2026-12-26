import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { CheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const alertVariants = cva(
  "group/alert grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg px-6 py-5 text-left text-base",
  {
    variants: {
      variant: {
        default: "bg-card",
        destructive: "bg-destructive-soft",
        success: "bg-success-soft",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const ICONS = {
  default: InfoIcon,
  destructive: TriangleAlertIcon,
  success: CheckIcon,
};

function Alert({
  className,
  variant,
  children,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  const tone = variant ?? "default";
  const Icon = ICONS[tone];

  return (
    <div
      data-slot="alert"
      data-variant={tone}
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      <Icon
        aria-hidden="true"
        className="row-span-2 mt-0.5 size-6 stroke-[2.25] group-data-[variant=destructive]/alert:text-destructive group-data-[variant=success]/alert:text-success"
      />
      {children}
    </div>
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 pt-0.5 text-lg font-bold group-data-[variant=destructive]/alert:text-destructive group-data-[variant=success]/alert:text-success [&_a]:underline [&_a]:underline-offset-4",
        className,
      )}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 text-pretty break-words [&_a:not([data-slot])]:font-semibold [&_a:not([data-slot])]:underline [&_a:not([data-slot])]:underline-offset-4",
        className,
      )}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription };
