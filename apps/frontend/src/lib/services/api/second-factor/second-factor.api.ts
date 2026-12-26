import { api, getApiError } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import { WrongCodeError } from "@/lib/services/api/auth/auth.api";

/** Two-step sign-in of the person who is signed in. */
export type SecondFactor = {
  isOn: boolean;
  setUp: "allowed" | "not_owner" | "needs_link";
};

/** Shown only once. */
export type SecondFactorSetUp = {
  /** What the picture for the authenticator app says. Holds the secret. */
  uri: string;
  recoveryCodes: string[];
};

export async function getSecondFactor(): Promise<ApiResponse<SecondFactor>> {
  const response = await api.get<ApiResponse<SecondFactor>>("/second-factor");

  return response.data;
}

/** Nothing is on until a first code from the app has been entered. */
export async function setUpSecondFactor(
  password: string,
): Promise<ApiResponse<SecondFactorSetUp>> {
  const response = await api.post<ApiResponse<SecondFactorSetUp>>(
    "/second-factor/set-up",
    { password },
  );

  return response.data;
}

/** Turns it on and starts a new session. Throws a `WrongCodeError`. */
export async function confirmSecondFactor(code: string): Promise<void> {
  try {
    await api.post("/second-factor/confirm", { code });
  } catch (error) {
    if (getApiError(error)?.code === "WRONG_CODE") {
      throw new WrongCodeError("The code is wrong", { cause: error });
    }

    throw error;
  }
}
