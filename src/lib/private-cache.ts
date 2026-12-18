export const PRIVATE_CACHE_CLEAR_MESSAGE = "xiaoan:clear-private-caches";

export async function clearPrivateBrowserCaches(): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      const keys = Array.from(
        { length: window.sessionStorage.length },
        (_, index) => window.sessionStorage.key(index)
      ).filter((key): key is string => Boolean(key));
      for (const key of keys) {
        if (key.startsWith("xiaoan.learning-session.v1.")) {
          window.sessionStorage.removeItem(key);
        }
      }
    } catch {
      // 存储受限时不阻断退出或孩子切换后的服务端会话清理。
    }
  }

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration().catch(
      () => null
    );
    const worker =
      registration?.active ||
      registration?.waiting ||
      registration?.installing ||
      null;
    worker?.postMessage({ type: PRIVATE_CACHE_CLEAR_MESSAGE });
  }

  if (typeof caches !== "undefined") {
    const keys = await caches.keys().catch(() => []);
    await Promise.all(
      keys
        .filter((key) => key.startsWith("student-web-private-"))
        .map((key) => caches.delete(key).catch(() => false))
    );
  }
}
