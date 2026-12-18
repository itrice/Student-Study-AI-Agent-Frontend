export const FAMILY_SESSION_STORAGE_KEY = "xiaoan.family-session.v1";

export type StorageLike = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

let runtimeToken = "";
const authRequiredListeners = new Set<() => void>();

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStoredFamilyToken(
  storage: StorageLike | null = browserStorage()
): string {
  if (!storage) return "";
  try {
    return storage.getItem(FAMILY_SESSION_STORAGE_KEY)?.trim() || "";
  } catch {
    return "";
  }
}

export function writeStoredFamilyToken(
  token: string,
  storage: StorageLike | null = browserStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(FAMILY_SESSION_STORAGE_KEY, token.trim());
  } catch {
    // 内存态仍保留 token；存储受限不等于当前页面无法完成登录。
  }
}

export function clearStoredFamilyToken(
  storage: StorageLike | null = browserStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(FAMILY_SESSION_STORAGE_KEY);
  } catch {
    // 忽略存储受限；内存 token 已在调用处清除。
  }
}

export function getFamilyToken(): string {
  return runtimeToken || readStoredFamilyToken();
}

export function setFamilyToken(token: string): void {
  runtimeToken = token.trim();
  if (runtimeToken) writeStoredFamilyToken(runtimeToken);
  else clearStoredFamilyToken();
}

export function clearFamilyToken(): void {
  runtimeToken = "";
  clearStoredFamilyToken();
}

export function subscribeAuthRequired(listener: () => void): () => void {
  authRequiredListeners.add(listener);
  return () => authRequiredListeners.delete(listener);
}

export function notifyAuthRequired(): void {
  for (const listener of authRequiredListeners) listener();
}
