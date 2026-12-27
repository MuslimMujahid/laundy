import { useLayoutEffect, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { Nota } from "./nota";

/** The browser puts the address and the date in the margin of the page. */
const PAPER = `
  @page { margin: 0; }
  @media print { body > :not([data-nota-sheet]) { display: none !important; } }
`;

type NotaSheetProps = ComponentProps<typeof Nota> & {
  /** Once the print window has closed. */
  onPrinted: () => void;
};

/** A nota that is only on paper. While it is there, nothing else is. */
export function NotaSheet({ onPrinted, ...nota }: NotaSheetProps) {
  const { reference } = nota.ticket;

  // Browsers suggest the title of the page as the name of a PDF.
  useLayoutEffect(() => {
    const pageTitle = document.title;

    document.title = `Nota ${reference}`;

    return () => {
      document.title = pageTitle;
    };
  }, [reference]);

  useLayoutEffect(() => {
    window.addEventListener("afterprint", onPrinted);

    return () => window.removeEventListener("afterprint", onPrinted);
  }, [onPrinted]);

  return createPortal(
    <div data-nota-sheet className="hidden print:block">
      <style>{PAPER}</style>
      <Nota {...nota} />
    </div>,
    document.body,
  );
}
