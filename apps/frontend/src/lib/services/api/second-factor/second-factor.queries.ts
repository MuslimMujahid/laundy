import { queryOptions, useMutation } from "@tanstack/react-query";
import {
  confirmSecondFactor,
  getSecondFactor,
  setUpSecondFactor,
} from "./second-factor.api";

export const secondFactorQueryOptions = () =>
  queryOptions({ queryKey: ["second-factor"], queryFn: getSecondFactor });

/** Nothing keeps the secret once the page has let go of it. */
export function useSetUpSecondFactor() {
  return useMutation({
    mutationFn: setUpSecondFactor,
    networkMode: "always",
    gcTime: 0,
  });
}

export function useConfirmSecondFactor() {
  return useMutation({
    mutationFn: confirmSecondFactor,
    networkMode: "always",
  });
}
