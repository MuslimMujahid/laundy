import { useQueryClient } from "@tanstack/react-query";
import { PrinterIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { flushSync } from "react-dom";
import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { ticketQueryOptions } from "@/lib/services/api/tickets/tickets.queries";
import type { Nota } from "./nota";
import { NotaSheet } from "./nota-sheet";
import { whyNoNota } from "./why-no-nota";

type NotaPrintOptions = { ticket: Ticket; shopName: string };

export type NotaPrint = ReturnType<typeof useNotaPrint>;

/** Prints the nota of a ticket without leaving the page. */
export function useNotaPrint({ ticket, shopName }: NotaPrintOptions) {
  const { reference } = ticket;
  const queryClient = useQueryClient();
  const isOnline = useIsOnline();
  const [isPreparing, setIsPreparing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const [sheet, setSheet] = useState<ComponentProps<typeof Nota> | null>(null);
  const clear = useCallback(() => setSheet(null), []);

  // Staff may have gone on to another ticket before the answer is there.
  const isHere = useRef(false);

  useEffect(() => {
    isHere.current = true;

    return () => {
      isHere.current = false;
    };
  }, []);

  /**
   * Asks the server first. A colleague may have just taken the payment. Asks
   * once, because staff who are waiting can press again.
   */
  const loadNota = () => {
    const now = { staleTime: 0, retry: false };

    return Promise.all([
      queryClient.fetchQuery({ ...ticketQueryOptions(reference), ...now }),
      queryClient.fetchQuery({ ...shopDetailsQueryOptions(), ...now }),
    ]);
  };

  async function print() {
    setIsPreparing(true);
    setFailure(null);

    let loaded: Awaited<ReturnType<typeof loadNota>>;

    try {
      loaded = await loadNota();
    } catch {
      // Whatever went wrong, paper with an old payment status is worse.
      setIsPreparing(false);

      setFailure(
        "The nota wasn't printed, because the server didn't confirm that it is up to date. Try again.",
      );

      return;
    }

    if (!isHere.current) {
      return;
    }

    const [{ data: current }, { data: texts }] = loaded;
    const reasonForNone = whyNoNota(current);

    if (reasonForNone !== null) {
      setIsPreparing(false);
      setFailure(`The nota wasn't printed. ${reasonForNone}`);

      return;
    }

    // It has to be on the page before the print window looks at it.
    flushSync(() => {
      setIsPreparing(false);
      setSheet({ ticket: current, shopName, texts, confirmedAt: Date.now() });
    });

    window.print();
  }

  return {
    hasNota: whyNoNota(ticket) === null,
    isOnline,
    isPreparing,
    failure,
    sheet,
    clear,
    print,
  };
}

type NotaButtonProps = Pick<
  ComponentProps<typeof Button>,
  "size" | "className" | "aria-describedby"
> & { nota: NotaPrint };

/** Opens the print window. Nothing for a ticket without a nota. */
export function NotaButton({ nota, ...props }: NotaButtonProps) {
  const { hasNota, isOnline, isPreparing, sheet, clear, print } = nota;

  return (
    <>
      {hasNota ? (
        <Button
          variant="outline"
          focusableWhenDisabled
          disabled={!isOnline || isPreparing}
          {...props}
          {...singlePress(() => void print())}
        >
          <PrinterIcon aria-hidden="true" />
          Print nota
        </Button>
      ) : null}
      {sheet ? <NotaSheet {...sheet} onPrinted={clear} /> : null}
    </>
  );
}
