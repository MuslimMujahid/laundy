import { api } from "@/lib/services/api/api";

export type SignInVariables = {
  email: string;
  password: string;
};

export type ChoosePasswordVariables = {
  /** From the link that the owner passed on. Works once. */
  token: string;
  newPassword: string;
};

export async function signIn(variables: SignInVariables): Promise<void> {
  await api.post("/api/auth/sign-in/email", variables);
}

export async function signOut(): Promise<void> {
  await api.post("/api/auth/sign-out", {});
}

export async function choosePassword(
  variables: ChoosePasswordVariables,
): Promise<void> {
  await api.post("/api/auth/reset-password", variables);
}
