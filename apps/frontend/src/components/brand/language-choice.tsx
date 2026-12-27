import { LANGUAGES, getLanguage, t, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";

type LanguageChoiceProps = {
  /** Only "EN" and "ID" on a computer, beside other things in one row. */
  isCompact?: boolean;
  isLocked?: boolean;
  onChoose: (language: Language) => void;
  className?: string;
};

/** Both languages in their own words, with the one that is on filled in. */
export function LanguageChoice({
  isCompact = false,
  isLocked = false,
  onChoose,
  className,
}: LanguageChoiceProps) {
  const current = getLanguage();

  return (
    <div
      role="group"
      aria-label={t("Language")}
      className={cn(
        "flex w-fit rounded-full border-[1.5px] border-input bg-card p-0.5",
        className,
      )}
    >
      {LANGUAGES.map(({ value, name, short }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-label={name}
          aria-pressed={value === current}
          // Stays focusable, so that the focus isn't lost while it is saved.
          aria-disabled={isLocked}
          className={cn(
            "h-10 cursor-pointer rounded-full px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            isCompact && "lg:h-8 lg:px-2.5 lg:text-sm",
            value === current
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
            isLocked && "cursor-default opacity-60",
          )}
          onClick={() => {
            if (!isLocked && value !== current) {
              onChoose(value);
            }
          }}
        >
          <span className={cn(isCompact && "lg:hidden")}>{name}</span>
          {isCompact ? <span className="hidden lg:inline">{short}</span> : null}
        </button>
      ))}
    </div>
  );
}
