import { API_BASE_URL } from "./config";
import {
  getFamilyToken,
  notifyAuthRequired
} from "./auth-storage";

const configuredBase = API_BASE_URL?.trim() || "/api";
export const apiBase = configuredBase.replace(/\/+$/, "");

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function buildApiHeaders(
  optionsHeaders?: HeadersInit,
  {
    hasBody = false,
    token = getFamilyToken()
  }: { hasBody?: boolean; token?: string } = {}
): Headers {
  const headers = new Headers(optionsHeaders || {});
  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("X-Family-Session")) {
    headers.set("X-Family-Session", token);
  }
  return headers;
}

function responseError(payload: unknown, status: number): ApiError {
  const data =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const message =
    (typeof data.error === "string" && data.error) ||
    (typeof data.message === "string" && data.message) ||
    "请求失败，请稍后重试";
  const error = new Error(message) as ApiError;
  error.status = status;
  error.code = typeof data.code === "string" ? data.code : undefined;
  return error;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; status: number }> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    credentials: "same-origin",
    headers: buildApiHeaders(options.headers, {
      hasBody: options.body !== undefined && options.body !== null
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && getFamilyToken()) notifyAuthRequired();
    throw responseError(payload, response.status);
  }
  return { data: payload as T, status: response.status };
}

export async function apiDetailed<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; status: number }> {
  return requestJson<T>(path, options);
}

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return (await requestJson<T>(path, options)).data;
}

export async function apiBinary(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    credentials: "same-origin",
    headers: buildApiHeaders(options.headers)
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && getFamilyToken()) notifyAuthRequired();
    throw responseError(payload, response.status);
  }
  return response;
}
