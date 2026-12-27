import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { Page } from "@/components/shop/page";
import { t } from "@/lib/i18n";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import { SETTINGS_PAGES } from "./settings-pages";

/** Where an owner finds everything that they set up once. */
export function SettingsList() {
  const { data: details } = useQuery(shopDetailsQueryOptions());
  const isNotaEmpty = details?.data.version === 0;

  return (
    <Page>
      <h1 className="text-2xl font-bold lg:text-3xl">{t("Settings")}</h1>
      <ul className="divide-y overflow-hidden soft-card">
        {SETTINGS_PAGES.map(({ to, name, description }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex items-center gap-4 px-4 py-4 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:px-8"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold">{name()}</span>
                <span className="block text-muted-foreground">
                  {description()}
                </span>
                {to === "/settings/shop" && isNotaEmpty ? (
                  <span className="mt-1 block font-medium">
                    {t("The nota says nothing about the shop yet.")}
                  </span>
                ) : null}
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
