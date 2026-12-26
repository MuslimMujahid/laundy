import { api, getAuthErrorCode } from "@/lib/services/api/api";

export type SignInVariables = {
  email: string;
  password: string;
};

export type EnterCodeVariables = {
  /** From the authenticator app, or one of the recovery codes. */
  kind: "app" | "recovery";
  code: string;
};

export type ChoosePasswordVariables = {
  /** From the link that the owner passed on. Works once. */
  token: string;
  newPassword: string;
};

/**
 * The code was wrong. Better Auth answers that with 401, which everywhere else
 * means that the session is over.
 */
export class WrongCodeError extends Error {}

/** The password is right, but without a code there is no session yet. */
export type SignInResult = { needsCode: boolean };

export async function signIn(
  variables: SignInVariables,
): Promise<SignInResult> {
  const { data } = await api.post<{ twoFactorRedirect?: boolean }>(
    "/api/auth/sign-in/email",
    variables,
  );

  return { needsCode: data.twoFactorRedirect === true };
}

/** Starts a session with a second factor. Throws a `WrongCodeError`. */
export async function enterCode({
  kind,
  code,
}: EnterCodeVariables): Promise<void> {
  const path = kind === "app" ? "verify-totp" : "verify-backup-code";

  try {
    await api.post(`/api/auth/two-factor/${path}`, { code });
  } catch (error) {
    const refusal = getAuthErrorCode(error);

    if (refusal === "INVALID_CODE" || refusal === "INVALID_BACKUP_CODE") {
      throw new WrongCodeError("The code is wrong", { cause: error });
    }

    throw error;
  }
}

export async function signOut(): Promise<void> {
  await api.post("/api/auth/sign-out", {});
}

export async function choosePassword(
  variables: ChoosePasswordVariables,
): Promise<void> {
  await api.post("/api/auth/reset-password", variables);
}
