import { act } from "@testing-library/react";

/**
 * Lets everything that was started finish, such as a request to a fake backend
 * and the loads after it. Counts turns instead of time, so that a busy computer
 * can't end it too early.
 */
export function settle(turns = 30): Promise<void> {
  return act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
}
