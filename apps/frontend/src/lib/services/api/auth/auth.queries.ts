import { useMutation } from "@tanstack/react-query";
import { choosePassword, enterCode, signIn, signOut } from "./auth.api";

// "always" makes these fail at once while offline. By default they would wait
// and run on reconnect, perhaps after someone else has taken the computer.
export function useSignIn() {
  return useMutation({ mutationFn: signIn, networkMode: "always" });
}

export function useEnterCode() {
  return useMutation({ mutationFn: enterCode, networkMode: "always" });
}

export function useSignOut() {
  return useMutation({ mutationFn: signOut, networkMode: "always" });
}

export function useChoosePassword() {
  return useMutation({ mutationFn: choosePassword, networkMode: "always" });
}
