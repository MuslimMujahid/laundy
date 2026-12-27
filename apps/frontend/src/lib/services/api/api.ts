import axios from "axios";
import type { AxiosError } from "axios";
import { getLanguage, hasTranslation, translateMessage } from "@/lib/i18n";
import type { ApiErrorResponse } from "./api.types";

const apiUrl = import.meta.env.VITE_API_URL;

if (!apiUrl) {
  throw new Error(
    "VITE_API_URL is not set. Configure it using the root .env.example.",
  );
}

export const api = axios.create({
  baseURL: apiUrl,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
  // Without a limit, a backend that never answers leaves the UI loading
  // forever. Pass a higher `timeout` for slow requests such as uploads.
  timeout: 15_000,
  timeoutErrorMessage: "The server took too long to respond",
});

function extractApiErrorMessage(
  error: AxiosError<ApiErrorResponse>,
): string | null {
  const responseMessage = error.response?.data?.error?.message;

  if (typeof responseMessage === "string" && responseMessage.trim()) {
    return responseMessage;
  }

  if (typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }

  return null;
}

/** The HTTP status of a failed request, or null when no reply arrived. */
export function getErrorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? (error.response?.status ?? null) : null;
}

/** True for an answer such as 403 or 404, which replaces what was shown. */
export function isRefused(error: unknown): boolean {
  const status = getErrorStatus(error);

  // These two only say that it didn't work this time.
  return (
    status !== null &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  );
}

/** True unless the backend clearly refused the change. */
export function isOutcomeUnknown(error: unknown): boolean {
  const status = getErrorStatus(error);

  // Says that a photo couldn't be stored, so its payment was never saved.
  if (getApiError(error)?.code === "PHOTO_STORAGE_UNAVAILABLE") {
    return false;
  }

  return status === null || status === 408 || status >= 500;
}

/** The backend's own error, or null when the reply didn't come from it. */
export function getApiError(error: unknown): ApiErrorResponse["error"] | null {
  return axios.isAxiosError<Partial<ApiErrorResponse>>(error)
    ? (error.response?.data?.error ?? null)
    : null;
}

/** Better Auth's own error code, for requests to `/api/auth`. */
export function getAuthErrorCode(error: unknown): string | null {
  return axios.isAxiosError<{ code?: string }>(error)
    ? (error.response?.data?.code ?? null)
    : null;
}

/** Servers answer in English. What isn't translated is no help in Indonesian. */
function describe(message: string | null, fallbackMessage: string): string {
  if (message === null) {
    return fallbackMessage;
  }

  return getLanguage() === "en" || hasTranslation(message)
    ? translateMessage(message)
    : fallbackMessage;
}

export function toApiError(error: unknown, fallbackMessage: string): Error {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return new Error(describe(extractApiErrorMessage(error), fallbackMessage));
  }

  if (error instanceof Error && error.message) {
    return new Error(translateMessage(error.message));
  }

  return new Error(fallbackMessage);
}

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error),
);
