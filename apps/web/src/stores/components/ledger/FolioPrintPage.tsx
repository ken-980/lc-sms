/**
 * @file FolioPrintPage.tsx
 * @description Standalone Store Form 1 ("ALLOCATED STORE LEDGER") print view with quantity-only columns and auto-print.
 */
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import "@/stores/components/ledger/ledger.print.css";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { fetchLedgerFolioEntries } from "../../api/stores.ledger.api";
import type {
  FolioHeader,
  LedgerEntriesResponse,
} from "../../types/ledger.types";

/**
 * Renders `/storekeeper/ledger/:folioId/print` without shell chrome for Store Form 1 printing.
 */
export function FolioPrintPage() {
  const folio = useLoaderData() as FolioHeader;
  const params = useParams();
  const [searchParams] = useSearchParams();
  const folioId = params.folioId ?? folio.folioId;

  const [ledgerData, setLedgerData] = useState<LedgerEntriesResponse>({
    entries: [],
    meta: {
      nextCursor: null,
      hasMore: false,
      openingBalance: null,
      totalReceipts: 0,
      totalIssues: 0,
      closingBalance: null,
      sequenceVerified: true,
    },
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;

    void fetchLedgerFolioEntries(folioId, { from, to, limit: 200 })
      .then((res) => {
        if (active) {
          setLedgerData(res);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setLoaded(true);
        }
      });

    return () => {
      active = false;
    };
  }, [folioId, searchParams]);

  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  const printedOn = formatLedgerDate(new Date());
  const rowsPerPage = 24;
  const pages: (typeof ledgerData.entries)[] = [];
  for (let i = 0; i < ledgerData.entries.length; i += rowsPerPage) {
    pages.push(ledgerData.entries.slice(i, i + rowsPerPage));
  }
  if (pages.length === 0) {
    pages.push([]);
  }

  return (
    <div className="ledger-print-sheet mx-auto max-w-[210mm] bg-white p-4 text-black">
      <div className="no-print mb-4 flex items-center justify-between border-b pb-3">
        <span className="text-xs font-medium text-neutral-700">
          Store Form 1 Print Preview — {folio.folioNumber} ({folio.item.name})
        </span>
        <Button
          type="button"
          size="sm"
          onClick={() => window.print()}
          className="rounded-md text-xs"
        >
          <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          Print
        </Button>
      </div>

      {pages.map((pageEntries, pageIndex) => {
        const pageNumber = pageIndex + 1;
        const totalPages = pages.length;
        const showBroughtForward = pageIndex > 0;
        const showCarriedForward = pageIndex < totalPages - 1;
        const lastEntryOnPage = pageEntries[pageEntries.length - 1];

        return (
          <section
            key={pageIndex}
            className={
              pageIndex < totalPages - 1
                ? "mb-8 flex min-h-[250mm] flex-col justify-between break-after-page"
                : "flex min-h-[250mm] flex-col justify-between"
            }
          >
            <div>
              {/* Repeated Page Header */}
              <div className="mb-3 border-b-2 border-black pb-2">
                <div className="flex items-start justify-between">
                  <div className="w-24" />
                  <h1 className="text-center text-base font-bold tracking-wider uppercase">
                    ALLOCATED STORE LEDGER
                  </h1>
                  <div className="w-24 text-right font-mono text-xs font-bold">
                    Folio: {folio.folioNumber}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <strong>Article:</strong> {folio.item.name} (
                    <span className="font-mono">{folio.item.code}</span>)
                  </div>
                  <div>
                    <strong>Unit of quantity:</strong>{" "}
                    <span className="font-mono">{folio.unitSymbol}</span>
                  </div>
                </div>
              </div>

              {/* Quantity-only Store Form 1 Table */}
              <table className="ledger-print-table text-[10pt]">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">R.V. / I.V.</th>
                    <th scope="col">From whom received / To whom issued</th>
                    <th scope="col">Purpose of Issue (S.R. 57)</th>
                    <th scope="col" className="text-right">
                      Quantity
                    </th>
                    <th scope="col" className="text-right">
                      Balance
                    </th>
                    <th scope="col">Signature</th>
                  </tr>
                </thead>
                <tbody>
                  {showBroughtForward && lastEntryOnPage ? (
                    <tr className="ledger-period-row">
                      <td>{printedOn}</td>
                      <td>—</td>
                      <td>Balance brought forward</td>
                      <td />
                      <td className="text-right font-mono tabular-nums" />
                      <td className="text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(lastEntryOnPage.balanceAfter, {
                          allowZero: true,
                        })}
                      </td>
                      <td />
                    </tr>
                  ) : null}

                  {pageIndex === 0 &&
                  ledgerData.meta.openingBalance !== null &&
                  ledgerData.meta.openingBalance !== undefined ? (
                    <tr className="ledger-period-row">
                      <td>{printedOn}</td>
                      <td>—</td>
                      <td>Opening Balance</td>
                      <td />
                      <td className="text-right font-mono tabular-nums" />
                      <td className="text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(ledgerData.meta.openingBalance, {
                          allowZero: true,
                        })}
                      </td>
                      <td />
                    </tr>
                  ) : null}

                  {pageEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className={entry.isReversed ? "ledger-row-reversed" : ""}
                    >
                      <td className="whitespace-nowrap font-mono">
                        {formatLedgerDate(entry.date)}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        {entry.reference}
                      </td>
                      <td>{entry.particulars}</td>
                      <td>{entry.purpose}</td>
                      <td className="whitespace-nowrap text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(entry.quantity)}
                      </td>
                      <td className="whitespace-nowrap text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(entry.balanceAfter, {
                          allowZero: true,
                        })}
                      </td>
                      <td className="whitespace-nowrap font-mono">
                        {entry.signatureInitials ?? ""}
                      </td>
                    </tr>
                  ))}

                  {showCarriedForward && lastEntryOnPage ? (
                    <tr className="ledger-period-row">
                      <td>{printedOn}</td>
                      <td>—</td>
                      <td>Balance carried forward</td>
                      <td />
                      <td className="text-right font-mono tabular-nums" />
                      <td className="text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(lastEntryOnPage.balanceAfter, {
                          allowZero: true,
                        })}
                      </td>
                      <td />
                    </tr>
                  ) : null}

                  {pageIndex === totalPages - 1 &&
                  ledgerData.meta.closingBalance !== null &&
                  ledgerData.meta.closingBalance !== undefined ? (
                    <tr className="ledger-period-row">
                      <td className="font-mono">{printedOn}</td>
                      <td>—</td>
                      <td>Closing Stock as at {printedOn}</td>
                      <td />
                      <td className="text-right font-mono tabular-nums" />
                      <td className="text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(ledgerData.meta.closingBalance, {
                          allowZero: true,
                        })}
                      </td>
                      <td />
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {/* Repeated Page Footer */}
            <footer className="mt-4 flex items-center justify-between border-t border-black pt-2 text-[9pt]">
              <div>
                <strong>GPC</strong> &bull; Printed: {printedOn}
              </div>
              <div className="font-mono">
                Folio {folio.folioNumber} &bull; Page {pageNumber} of{" "}
                {totalPages}
              </div>
              <div className="font-semibold">Store Form 1</div>
            </footer>
          </section>
        );
      })}
    </div>
  );
}