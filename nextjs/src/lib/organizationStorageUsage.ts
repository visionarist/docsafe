export const ORG_STORAGE_QUOTA_GIB = 250;
export const ORG_STORAGE_QUOTA_BYTES = ORG_STORAGE_QUOTA_GIB * 1024 ** 3;

export function parseRpcBigint(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  if (typeof value === "string") {
    const n = Number.parseInt(value, 10);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

export function formatUsedStorageBytes(bytes: number, locale: string): string {
  const fr = locale.toLowerCase().startsWith("fr");
  const fmt = (value: number, maxFractionDigits: number, minFractionDigits = 0) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: minFractionDigits,
      maximumFractionDigits: maxFractionDigits,
    }).format(value);

  if (bytes >= 1024 ** 3) {
    return `${fmt(bytes / 1024 ** 3, 2)} ${fr ? "Go" : "GB"}`;
  }
  if (bytes >= 1024 ** 2) {
    return `${fmt(bytes / 1024 ** 2, 2)} ${fr ? "Mo" : "MB"}`;
  }
  if (bytes >= 1024) {
    return `${fmt(bytes / 1024, 0)} ${fr ? "Ko" : "KB"}`;
  }
  return `${fmt(bytes, 0)} ${fr ? "o" : "B"}`;
}
