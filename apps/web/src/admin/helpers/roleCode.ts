/**
 * @file roleCodes.ts
 * @description Canonical role code normalization and human-readable role labels.
 */

const ROLE_ALIASES: Record<string, string> = {
  STORE_SENIOR: "SENIOR_STORE_KEEPER",
  SENIOR_STOREKEEPER: "SENIOR_STORE_KEEPER",
  STOREKEEPER: "STORE_KEEPER",
  DEPT_HEAD: "DEPARTMENT_HEAD",
  DEPT_STAFF: "DEPARTMENT_STAFF",
};

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Administrator",
  SYSTEM_ADMIN: "System Administrator",
  DEPARTMENT_HEAD: "Department Head",
  DEPARTMENT_STAFF: "Department Staff",
  SENIOR_STORE_KEEPER: "Senior Storekeeper",
  STORE_KEEPER: "Storekeeper",
  STOCK_CONTROL: "Stock Control Officer",
};

export function normalizeRoleCode(code: string): string {
  const normalized = code
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (!normalized) return "";
  return ROLE_ALIASES[normalized] ?? normalized;
}

export function normalizeRoleCodes(codes: readonly string[] = []): string[] {
  return Array.from(new Set(codes.map(normalizeRoleCode).filter(Boolean)));
}

export function formatRoleLabel(code: string, fallbackLabel?: string): string {
  const canonical = normalizeRoleCode(code);
  if (ROLE_LABELS[canonical]) {
    return ROLE_LABELS[canonical];
  }
  if (fallbackLabel && fallbackLabel.trim()) {
    return fallbackLabel.trim();
  }
  return canonical
    .split("_")
    .filter(Boolean)
    .map((part) => part[0] + part.slice(1).toLowerCase())
    .join(" ");
}
