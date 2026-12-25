import type { KeyboardEvent, MouseEvent } from "react";

/**
 * For a button that takes the place of another one. Holding Enter or
 * double-clicking the first button must not also press the second.
 */
export function singlePress(onPress: () => void) {
  return {
    onKeyDown: (event: KeyboardEvent) => {
      if (event.repeat) {
        event.preventDefault();
      }
    },
    onClick: (event: MouseEvent) => {
      if (event.detail <= 1) {
        onPress();
      }
    },
  };
}
