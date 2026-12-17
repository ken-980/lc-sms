/**
 * @file ledger.format.ts
 * @description Formatting and CSV export helpers for Stores Ledger views (dd/MM/yyyy and GHS).
 */

/**
 * Formats an ISO date string or Date into `dd/MM/yyyy`.
 */
export function formatLedgerDate(
  value: string | Date | null | undefined,
): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Formats a monetary value using the `GHS` prefix (never the cedi symbol).
 */
export function formatGhs(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "";
  }
  const formatted = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-GHS ${formatted}` : `GHS ${formatted}`;
}

/**
 * Trims a positive quantity to at most 4 decimal places without trailing zeros.
 * Returns an empty string when zero, null, or undefined so blank cells render cleanly.
 */
export function formatTrimmedQuantity(
  qty: number | null | undefined,
  options?: { allowZero?: boolean },
): string {
  if (qty === null || qty === undefined || !Number.isFinite(qty)) {
    return "";
  }
  const absVal = Math.abs(qty);
  if (absVal === 0 && !options?.allowZero) {
    return "";
  }
  const rounded = Number(absVal.toFixed(4));
  return String(rounded);
}

/**
 * Triggers a browser CSV download from rows of string/number cells.
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void {
  const escapeCell = (cell: string | number | null | undefined): string => {
    const str = cell === null || cell === undefined ? "" : String(cell);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const csvContent = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
