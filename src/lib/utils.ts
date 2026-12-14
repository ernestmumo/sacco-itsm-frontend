const DEFAULT_STELLAR_EXPLORER_BASE_URL =
  "https://stellar.expert/explorer/testnet";
const DEFAULT_STELLAR_HORIZON_BASE_URL = "https://horizon-testnet.stellar.org";

export function formatKsh(num: number | undefined | null): string {
  if (num === undefined || num === null) return "Ksh 0.00";
  return `Ksh ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getStellarExplorerBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_STELLAR_EXPLORER_BASE_URL?.trim();
  return (configured || DEFAULT_STELLAR_EXPLORER_BASE_URL).replace(/\/+$/, "");
}

export function getStellarHorizonBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL?.trim();
  return (configured || DEFAULT_STELLAR_HORIZON_BASE_URL).replace(/\/+$/, "");
}

export function shortenHash(
  hash: string | null | undefined,
  prefixLen = 4,
  suffixLen = 4
): string {
  const clean = typeof hash === "string" ? hash.trim() : "";
  if (!clean) return "";
  if (clean.length <= prefixLen + suffixLen + 3) return clean;
  return `${clean.slice(0, prefixLen)}...${clean.slice(-suffixLen)}`;
}

export function shortenPublicKey(
  publicKey: string | null | undefined,
  prefixLen = 6,
  suffixLen = 4
): string {
  return shortenHash(publicKey, prefixLen, suffixLen);
}

export function getStellarTxUrl(txHash: string): string {
  return `${getStellarExplorerBaseUrl()}/tx/${encodeURIComponent(txHash.trim())}`;
}

export function getStellarHorizonTxUrl(txHash: string): string {
  return `${getStellarHorizonBaseUrl()}/transactions/${encodeURIComponent(txHash.trim())}`;
}

export function getStellarAccountUrl(publicKey: string): string {
  return `${getStellarExplorerBaseUrl()}/account/${encodeURIComponent(publicKey.trim())}`;
}
