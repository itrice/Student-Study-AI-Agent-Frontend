export interface NormalizedScanCreation {
  scanId: number;
  status: string;
  statusUrl?: string;
}

export function normalizeScanCreation(
  value: unknown
): NormalizedScanCreation | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as {
    scanId?: unknown;
    id?: unknown;
    status?: unknown;
    statusUrl?: unknown;
    scan?: {
      id?: unknown;
      status?: unknown;
      statusUrl?: unknown;
    };
  };
  const scanId =
    typeof payload.scanId === "number"
      ? payload.scanId
      : typeof payload.scan?.id === "number"
        ? payload.scan.id
        : typeof payload.id === "number"
          ? payload.id
          : null;
  if (!scanId) return null;
  const status =
    typeof payload.status === "string"
      ? payload.status
      : typeof payload.scan?.status === "string"
        ? payload.scan.status
        : "queued";
  const statusUrl =
    typeof payload.statusUrl === "string"
      ? payload.statusUrl
      : typeof payload.scan?.statusUrl === "string"
        ? payload.scan.statusUrl
        : undefined;
  return { scanId, status, statusUrl };
}
