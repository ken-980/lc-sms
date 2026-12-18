/**
 * @file Pure costing and non-blocking warning helpers for Stores Receipt Vouchers.
 */

export type StockCostBasis = "TAX_INCLUSIVE" | "TAX_EXCLUSIVE";

export interface CostingLineInput {
  lineNumber: number;
  baseQuantityAccepted: number;
  unitPrice: number;
}

export interface CostedLineResult {
  lineNumber: number;
  amount: number;
  taxAllocated: number;
  ledgerUnitCost: number;
  ledgerValue: number;
}

export interface SrvWarning {
  code:
    | "EXCEEDS_CONTRACT_REMAINING"
    | "INVOICE_TOTAL_MISMATCH"
    | "DUPLICATE_INVOICE"
    | "MISSING_REQUIRED_PHOTO";
  message: string;
  meta?: Record<string, unknown>;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 1e4) / 1e4;
}

/**
 * Computes line amounts, pro-rata tax allocation, ledger unit costs, and total
 * SRV value before leaving `DRAFT`. Line `ledgerValue` values sum exactly to
 * `totalValue` (remainder assigned to the last line with accepted quantity).
 *
 * @param {CostingLineInput[]} lines Lines with accepted base quantity and receipt unit price.
 * @param {{
 *   costBasis: StockCostBasis;
 *   invoiceExclusiveTotal?: number | null;
 *   invoiceTotal?: number | null;
 * }} invoice Cost basis and invoice totals.
 * @returns {{ lines: CostedLineResult[]; totalValue: number; taxPool: number }}
 */
export function computeSrvCosting(
  lines: CostingLineInput[],
  invoice: {
    costBasis: StockCostBasis;
    invoiceExclusiveTotal?: number | null;
    invoiceTotal?: number | null;
  },
): { lines: CostedLineResult[]; totalValue: number; taxPool: number } {
  const amounts = lines.map((l) =>
    round2(l.baseQuantityAccepted * l.unitPrice),
  );
  const sumAmounts = round2(amounts.reduce((acc, a) => acc + a, 0));

  let taxPool = 0;
  if (
    invoice.costBasis === "TAX_INCLUSIVE" &&
    invoice.invoiceExclusiveTotal != null &&
    invoice.invoiceTotal != null
  ) {
    taxPool = Math.max(
      0,
      round2(invoice.invoiceTotal - invoice.invoiceExclusiveTotal),
    );
  }

  let allocatedTaxSum = 0;
  const taxShares = lines.map((_, idx) => {
    if (taxPool <= 0 || sumAmounts <= 0) return 0;
    if (idx === lines.length - 1) {
      return round2(taxPool - allocatedTaxSum);
    }
    const share = round2((taxPool * amounts[idx]) / sumAmounts);
    allocatedTaxSum = round2(allocatedTaxSum + share);
    return share;
  });

  const computed: CostedLineResult[] = lines.map((line, idx) => {
    const amount = amounts[idx];
    const taxAllocated = taxShares[idx];
    const ledgerValue = round2(amount + taxAllocated);
    const ledgerUnitCost =
      line.baseQuantityAccepted > 0
        ? round4(ledgerValue / line.baseQuantityAccepted)
        : 0;

    return {
      lineNumber: line.lineNumber,
      amount,
      taxAllocated,
      ledgerUnitCost,
      ledgerValue,
    };
  });

  const totalValue = round2(
    computed.reduce((acc, l) => acc + l.ledgerValue, 0),
  );

  // Guard against floating-point rounding drift on the final line
  if (computed.length > 0) {
    const diff = round2(
      totalValue - computed.reduce((s, x) => s + x.ledgerValue, 0),
    );
    if (diff !== 0) {
      const last = computed[computed.length - 1];
      last.ledgerValue = round2(last.ledgerValue + diff);
    }
  }

  return { lines: computed, totalValue, taxPool };
}
