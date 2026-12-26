import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type RefObject,
} from "react";

/**
 * When a refresh removes what had the keyboard focus, the focus moves to the
 * target instead of to the top of the page. Spread the result on the element
 * around everything that can disappear.
 */
export function useFocusRecovery(target: RefObject<HTMLElement | null>) {
  const focusedRef = useRef<Element | null>(null);

  useLayoutEffect(() => {
    if (focusedRef.current && !focusedRef.current.isConnected) {
      const { activeElement, body } = document;
      const isLost = activeElement === null || activeElement === body;

      // What disappeared may have passed the focus on by itself, and React
      // sends no events while it updates the page.
      focusedRef.current = isLost ? null : activeElement;

      if (isLost) {
        target.current?.focus();
      }
    }
  });

  return {
    onFocus: (event: FocusEvent) => {
      focusedRef.current = event.target;
    },
    // Not called when the focused element is removed.
    onBlur: () => {
      focusedRef.current = null;
    },
  };
}
