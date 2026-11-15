export function formatKsh(num: number | undefined | null): string {
  if (num === undefined || num === null) return "Ksh 0.00";
  return `Ksh ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
