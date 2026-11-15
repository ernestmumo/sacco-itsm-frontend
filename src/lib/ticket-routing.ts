export const CATEGORY_SEVERITY_MAP: Record<string, string> = {
  "MPESA_FAILURE":          "CRITICAL",   // 1-hour SLA
  "TRANSACTION_DISPUTE":    "CRITICAL",   // 1-hour SLA
  "UTILITY_NOT_RECEIVED":   "HIGH",       // 4-hour SLA
  "AIRTIME_NOT_RECEIVED":   "HIGH",       // 4-hour SLA
  "LOAN_DELAY":             "MEDIUM",     // Business day SLA
  "ACCOUNT_ISSUE":          "MEDIUM",     // Business day SLA
  "GENERAL":                "LOW",        // Best effort
};

export function deriveSeverity(category: string | null | undefined): string {
  if (!category) return "MEDIUM";
  return CATEGORY_SEVERITY_MAP[category] || "MEDIUM";
}

export function deriveSlaDeadline(severity: string): Date {
  const now = new Date();
  const hours: Record<string, number> = { CRITICAL: 1, HIGH: 4, MEDIUM: 24, LOW: 72 };
  return new Date(now.getTime() + (hours[severity] || 24) * 60 * 60 * 1000);
}
