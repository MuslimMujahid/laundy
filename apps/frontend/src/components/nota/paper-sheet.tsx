import { useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The browser puts the address and the date in the margin of the page. */
const PAGE = `
  @page { margin: 0; }
  @media print { body > :not([data-paper-sheet]) { display: none !important; } }
`;

type PaperSheetProps = {
  /** What browsers suggest as the name of a PDF. */
  title: string;
  /** Once the print window has closed. */
  onPrinted: () => void;
  children: ReactNode;
};

/** What is only on paper. While it is there, nothing else is printed. */
export function PaperSheet({ title, onPrinted, children }: PaperSheetProps) {
  useLayoutEffect(() => {
    const pageTitle = document.title;

    document.title = title;

    return () => {
      document.title = pageTitle;
    };
  }, [title]);

  useLayoutEffect(() => {
    window.addEventListener("afterprint", onPrinted);

    return () => window.removeEventListener("afterprint", onPrinted);
  }, [onPrinted]);

  return createPortal(
    <div data-paper-sheet className="hidden print:block">
      <style>{PAGE}</style>
      <div>{children}</div>
    </div>,
    document.body,
  );
}
