import { api } from "@/lib/services/api/api";

export type SignInVariables = {
  email: string;
  password: string;
};

export async function signIn(variables: SignInVariables): Promise<void> {
  await api.post("/api/auth/sign-in/email", variables);
}

export async function signOut(): Promise<void> {
  await api.post("/api/auth/sign-out", {});
}
