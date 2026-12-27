import { Panel } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { LANGUAGES, t, useLanguage } from "@/lib/i18n";
import { isOutcomeUnknown, toApiError } from "@/lib/services/api/api";
import { useSetShopLanguage } from "@/lib/services/api/shop-language/shop-language.queries";
import { cn } from "@/lib/utils/cn";

/** The one language of the shop. A choice counts at once, for everyone. */
export function LanguageSetting({ membershipId }: { membershipId: string }) {
  const current = useLanguage();
  const { mutate, isPending, error, variables } = useSetShopLanguage();

  // Only the reply may have got lost. The session then has the new language.
  const failure = variables?.language === current ? null : error;

  return (
    <Panel
      role="group"
      aria-labelledby="language-title"
      aria-describedby="language-hint"
      className="lg:px-10 lg:py-8"
    >
      <div className="flex flex-col gap-x-10 gap-y-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-prose">
          <h2 id="language-title" className="text-xl font-bold">
            {t("Language")}
          </h2>
          <p id="language-hint" className="mt-1 text-muted-foreground">
            {t(
              "For everyone in the shop, and for customers: also notas and WhatsApp messages change. What you typed yourself, such as the names of services, stays as it is.",
            )}
          </p>
        </div>
        {/* Both in their own words, for people who can't read the other one. */}
        <div className="flex w-fit shrink-0 rounded-full border-[1.5px] border-input bg-card p-0.5">
          {LANGUAGES.map(({ value, name }) => (
            <button
              key={value}
              type="button"
              lang={value}
              aria-pressed={value === current}
              // Stays focusable, so that the focus isn't lost while it saves.
              aria-disabled={isPending}
              className={cn(
                "h-11 cursor-pointer rounded-full px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                value === current
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
                isPending && "cursor-default opacity-60",
              )}
              onClick={() => {
                if (!isPending && value !== current) {
                  mutate({ membershipId, language: value });
                }
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {failure ? (
        <Alert variant="destructive">
          <AlertTitle>
            {isOutcomeUnknown(failure)
              ? t("The language may not have changed")
              : t("The language wasn't changed")}
          </AlertTitle>
          <AlertDescription>
            {isOutcomeUnknown(failure)
              ? t("Check the connection, then choose it again.")
              : toApiError(failure, t("Please try again")).message}
          </AlertDescription>
        </Alert>
      ) : null}
    </Panel>
  );
}
