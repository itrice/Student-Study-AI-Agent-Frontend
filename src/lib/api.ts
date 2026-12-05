import { API_BASE_URL } from "./config";

const configuredBase = API_BASE_URL?.trim() || "/api";
export const apiBase = configuredBase.replace(/\/+$/, "");

export async function apiDetailed<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; status: number }> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      typeof payload.error === "string" ? payload.error : "请求失败，请稍后重试"
    ) as Error & { status?: number; code?: string };
    error.status = response.status;
    error.code = typeof payload.code === "string" ? payload.code : undefined;
    throw error;
  }
  return { data: payload as T, status: response.status };
}

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      typeof payload.error === "string" ? payload.error : "请求失败，请稍后重试"
    ) as Error & { status?: number; code?: string };
    error.status = response.status;
    error.code = typeof payload.code === "string" ? payload.code : undefined;
    throw error;
  }
  return payload as T;
}
