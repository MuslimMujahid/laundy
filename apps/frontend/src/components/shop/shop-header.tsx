import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDownIcon, MenuIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { LanguageChoice } from "@/components/brand/language-choice";
import { hasPickups } from "@/components/pickups/has-pickups";
import { TicketSearchForm } from "@/components/tickets/ticket-search-form";
import { buttonVariants } from "@/components/ui/button";
import { useTicketSearch } from "@/lib/hooks/use-ticket-search";
import { t, type Language } from "@/lib/i18n";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

/** A row of the menu on a phone, and a word in the header elsewhere. */
const MENU_ITEM = `${FOCUS} flex min-h-14 w-full cursor-pointer items-center border-b text-xl font-medium lg:min-h-0 lg:w-auto lg:border-b-4 lg:border-transparent lg:pt-1 lg:text-base lg:whitespace-nowrap`;

type ShopHeaderProps = {
  /** Unknown while it loads, and for someone without access. */
  session: ShopSession | undefined;
  /** The logo is in the middle of the page then, and not up here as well. */
  isOpening: boolean;
  isSigningOut: boolean;
  onSignOut: () => void;
  isChangingLanguage: boolean;
  onChooseLanguage: (language: Language) => void;
  /** Whether phones show the search field, which only fits above a list. */
  hasSearchRow: boolean;
};

export function ShopHeader({
  session,
  isOpening,
  isSigningOut,
  onSignOut,
  isChangingLanguage,
  onChooseLanguage,
  hasSearchRow,
}: ShopHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const isAtShop = session?.context === "shop" && session.roles.length > 0;
  const isCounterStaff = isAtShop && session.roles.includes("counter");
  const isOwner = session?.roles.includes("owner") === true;

  /** A phone's menu would cover the warning that something failed. */
  function closeMenu() {
    if (isMenuOpen) {
      setIsMenuOpen(false);
      menuButtonRef.current?.focus();
    }
  }

  const languageChoice = isOpening ? null : (
    <LanguageChoice
      isCompact={!isOwner}
      isLocked={isChangingLanguage}
      className={cn("my-4 lg:my-0", isOwner && "lg:my-1")}
      onChoose={(language) => {
        closeMenu();
        onChooseLanguage(language);
      }}
    />
  );

  const signOut = (
    <button
      type="button"
      className={cn(MENU_ITEM, "disabled:opacity-60", isOwner && "lg:py-1")}
      disabled={isSigningOut}
      onClick={() => {
        closeMenu();
        onSignOut();
      }}
    >
      {isSigningOut ? t("Signing out…") : t("Sign out")}
    </button>
  );

  return (
    <header
      className="foam-edge relative z-20 flex bg-card lg:sticky lg:top-0 flex-wrap items-center gap-x-6 px-4 lg:min-h-18 lg:flex-nowrap lg:gap-x-3 lg:px-6 xl:gap-x-6 xl:px-8"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isMenuOpen) {
          setIsMenuOpen(false);
          menuButtonRef.current?.focus();
        }
      }}
    >
      <Link
        to={isAtShop && !isCounterStaff ? "/tickets" : "/"}
        aria-label={t("Laundy, start page")}
        className={cn(FOCUS, "rounded-sm py-2.5 lg:py-0")}
      >
        <Logo className={cn("h-10 lg:h-11.5", isOpening && "invisible")} />
      </Link>
      {session ? (
        <p className="hidden min-w-0 truncate font-medium text-muted-foreground xl:block">
          {session.shop.name}
        </p>
      ) : null}

      <button
        ref={menuButtonRef}
        type="button"
        aria-expanded={isMenuOpen}
        aria-controls="shop-menu"
        className={cn(
          FOCUS,
          "ml-auto flex h-11 cursor-pointer items-center gap-2 rounded-sm font-semibold lg:hidden",
        )}
        onClick={() => setIsMenuOpen(!isMenuOpen)}
      >
        {isMenuOpen ? t("Close") : t("Menu")}
        {isMenuOpen ? (
          <XIcon aria-hidden="true" className="size-5" />
        ) : (
          <MenuIcon aria-hidden="true" className="size-5" />
        )}
      </button>

      {isAtShop ? (
        <div
          className={cn(
            "-mx-4 basis-[calc(100%+2rem)] items-start gap-3 px-4 pt-1 pb-3 lg:mx-0 lg:ml-auto lg:flex lg:max-w-75 lg:min-w-36 lg:flex-1 lg:basis-auto lg:p-0",
            hasSearchRow ? "flex" : "hidden",
          )}
        >
          <TicketSearchForm
            membershipId={session.membershipId}
            className="min-w-0 flex-1"
          />
          {isCounterStaff ? (
            <Link to="/" className={cn(buttonVariants(), "lg:hidden")}>
              {t("New ticket")}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div
        id="shop-menu"
        className={cn(
          "absolute inset-x-0 top-full z-10 bg-card min-h-[calc(100dvh-3.75rem)] flex-col px-4 pt-6 pb-8 lg:static lg:flex lg:min-h-0 lg:flex-row lg:items-center lg:gap-3 lg:p-0 xl:gap-6",
          isMenuOpen ? "flex" : "hidden",
          !isAtShop && "lg:ml-auto",
        )}
      >
        {session ? (
          <>
            <MenuLabel>{session.shop.name}</MenuLabel>
            <nav
              aria-label={t("Pages")}
              className="flex flex-col lg:flex-row lg:items-center lg:gap-3 xl:gap-6"
              onClick={() => setIsMenuOpen(false)}
            >
              {isAtShop ? (
                <TicketsLink membershipId={session.membershipId} />
              ) : null}
              {isCounterStaff && hasPickups(session.shop) ? (
                <PageLink to="/pickups">{t("Pickups")}</PageLink>
              ) : null}
              {session.context === "remote" ? (
                <PageLink to="/">{t("Overview")}</PageLink>
              ) : null}
              {isOwner ? (
                <>
                  <PageLink to="/payments">{t("Payments")}</PageLink>
                  <PageLink to="/reports">{t("Reports")}</PageLink>
                  <PageLink to="/prices">{t("Prices")}</PageLink>
                  <PageLink to="/staff">{t("Staff")}</PageLink>
                </>
              ) : null}
              {isCounterStaff ? (
                <Link
                  to="/"
                  className={cn(
                    MENU_ITEM,
                    "lg:h-11 lg:rounded-full lg:border-0 lg:bg-primary lg:px-4 lg:pt-0 xl:px-5 lg:font-semibold lg:text-primary-foreground lg:hover:bg-primary-light",
                  )}
                >
                  {t("New ticket")}
                </Link>
              ) : null}
            </nav>
          </>
        ) : null}

        {session && isOwner ? (
          <AccountMenu session={session} onChoose={() => setIsMenuOpen(false)}>
            {languageChoice}
            {signOut}
          </AccountMenu>
        ) : (
          <div className="mt-8 lg:mt-0 lg:flex lg:items-center lg:gap-6">
            {session ? (
              <p className="py-2 text-muted-foreground lg:py-0">
                {session.staffName}
              </p>
            ) : null}
            {languageChoice}
            {signOut}
          </div>
        )}
      </div>
    </header>
  );
}

function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="py-2 text-muted-foreground lg:hidden">{children}</p>;
}

const CURRENT_PAGE =
  "data-[status=active]:font-semibold data-[status=active]:text-primary lg:data-[status=active]:border-primary lg:data-[status=active]:text-current";

type PageLinkProps = {
  to: "/" | "/pickups" | "/payments" | "/reports" | "/prices" | "/staff";
  children: ReactNode;
};

function PageLink({ to, children }: PageLinkProps) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === "/" }}
      className={cn(MENU_ITEM, CURRENT_PAGE)}
    >
      {children}
    </Link>
  );
}

/** Goes to the lists themselves, not back to earlier search results. */
function TicketsLink({ membershipId }: { membershipId: string }) {
  const { setText } = useTicketSearch(membershipId);

  return (
    <Link
      to="/tickets"
      activeOptions={{ includeSearch: false }}
      className={cn(MENU_ITEM, CURRENT_PAGE)}
      onClick={() => setText(null)}
    >
      {t("Tickets")}
    </Link>
  );
}

type AccountMenuProps = {
  session: ShopSession;
  onChoose: () => void;
  /** The language, and the button to sign out. */
  children: ReactNode;
};

/** What an owner sets up once, for their account or for the shop. Always open in a phone's menu. */
function AccountMenu({ session, onChoose, children }: AccountMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { data: details } = useQuery(shopDetailsQueryOptions());

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handlePointerDown({ target }: PointerEvent) {
      if (!containerRef.current?.contains(target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);

    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className="relative mt-8 lg:mt-0"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          setIsOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <MenuLabel>{t("{name}, owner", { name: session.staffName })}</MenuLabel>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls="account-menu"
        className={cn(
          FOCUS,
          "hidden h-11 max-w-24 xl:max-w-40 cursor-pointer items-center gap-1 rounded-sm font-semibold lg:flex",
        )}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="truncate">{session.staffName}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
      </button>
      <div
        id="account-menu"
        className={cn(
          "lg:absolute lg:top-full lg:right-0 lg:w-max lg:max-w-80 lg:min-w-58 lg:flex-col lg:gap-3 lg:rounded-lg lg:border-[1.5px] lg:border-input lg:bg-card lg:px-6 lg:py-5",
          isOpen ? "lg:flex" : "lg:hidden",
        )}
      >
        <div className="hidden border-b pb-3 lg:block">
          <p className="text-lg font-bold break-words">{session.staffName}</p>
          <p className="text-sm text-muted-foreground">{t("Owner")}</p>
        </div>
        <Link
          to="/two-step"
          className={cn(MENU_ITEM, "lg:py-1 lg:font-semibold")}
          onClick={() => {
            setIsOpen(false);
            onChoose();
          }}
        >
          {session.secondFactor
            ? t("Two-step sign-in")
            : t("Set up two-step sign-in")}
        </Link>
        <Link
          to="/shop-details"
          className={cn(MENU_ITEM, "lg:py-1 lg:font-semibold")}
          onClick={() => {
            setIsOpen(false);
            onChoose();
          }}
        >
          {details?.data.version === 0
            ? t("Set up shop details")
            : t("Shop details")}
        </Link>
        <Link
          to="/computers"
          className={cn(MENU_ITEM, "lg:py-1 lg:font-semibold")}
          onClick={() => {
            setIsOpen(false);
            onChoose();
          }}
        >
          {t("Computers")}
        </Link>
        <Link
          to="/whatsapp"
          className={cn(MENU_ITEM, "lg:py-1 lg:font-semibold")}
          onClick={() => {
            setIsOpen(false);
            onChoose();
          }}
        >
          {t("WhatsApp messages")}
        </Link>
        {children}
      </div>
    </div>
  );
}
