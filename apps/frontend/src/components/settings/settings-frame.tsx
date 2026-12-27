import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";
import { SETTINGS_PAGES } from "./settings-pages";

type SettingsFrameProps = {
  children: ComponentProps<typeof ShopLayout>["children"];
};

/** Around one page of the settings, with the way to all the others. */
export function SettingsFrame({ children }: SettingsFrameProps) {
  return (
    <SettingsForOwner>
      {(session, actions) => (
        <div className="flex flex-1">
          <div className="hidden w-60 shrink-0 border-r px-4 py-10 xl:block">
            <nav aria-label={t("Settings")} className="sticky top-28">
              <ul className="flex flex-col gap-1">
                {SETTINGS_PAGES.map(({ to, name }) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className="flex min-h-11 items-center rounded-lg px-4 font-medium hover:bg-card focus-visible:outline-2 focus-visible:outline-ring data-[status=active]:bg-card data-[status=active]:font-semibold data-[status=active]:text-primary"
                    >
                      {name()}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            {/* The menu only fits beside a page on a wide screen. */}
            <div className="-mb-5 px-4 pt-7 sm:px-6 lg:-mb-6 lg:px-12 xl:hidden">
              <Link
                to="/settings"
                activeOptions={{ exact: true }}
                className={cn(
                  buttonVariants({ variant: "link", size: "inline" }),
                  "min-h-11",
                )}
              >
                <ChevronLeftIcon aria-hidden="true" />
                {t("All settings")}
              </Link>
            </div>
            {children(session, actions)}
          </div>
        </div>
      )}
    </SettingsForOwner>
  );
}

/** Loads nothing for anyone else. The server refuses them too. */
export function SettingsForOwner({ children }: SettingsFrameProps) {
  return (
    <ShopLayout>
      {(session, actions) =>
        session.roles.includes("owner") ? (
          children(session, actions)
        ) : (
          <Page>
            <Alert>
              <AlertTitle>
                {t("Only the owner can change the settings")}
              </AlertTitle>
              <AlertDescription>
                {t("Ask them if something about the shop has to be different.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
