/**
 * @file LedgerEntryDetailsPage.tsx
 * @description Drill-down page for /stores/ledger/entries/:id supporting Issue, Intake, and Marker rows.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { EntrySignatureCard } from "../../components/ledger/EntrySignatureCard";
import { GroupedPhotoGallery } from "../../components/ledger/GroupedPhotoGallery";
import { fetchLedgerEntryDetails } from "../../api/stores.ledger-books.api";
import type { LedgerEntryDetails } from "../../types/ledger-entry-details.types";
// import EntryTimelineEvent from

import type { EntryTimelineEvent } from "../../types/ledger-entry-details.types";

/**
 * Renders `/stores/ledger/entries/:id`.
 */
export function LedgerEntryDetailsPage() {
  const { id } = useParams();
  const [details, setDetails] = useState<LedgerEntryDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    void fetchLedgerEntryDetails(id)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load ledger entry details.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading ledger entry details...
      </div>
    );
  }

  if (error || !details) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-6xl rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
      >
        {error ?? "Ledger entry not found."}
      </div>
    );
  }

  const { breadcrumb } = details;
  const pageUrl = `/storekeeper/stock/books/${encodeURIComponent(
    breadcrumb.bookId,
  )}/pages/${breadcrumb.pageNumber}?highlight=${encodeURIComponent(breadcrumb.entryId)}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs print:border-none print:bg-white print:p-0">
        <div className="space-y-1">
          <Link
            to={pageUrl}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground print:hidden"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to {breadcrumb.bookTitle}, Page {breadcrumb.pageNumber} (Row{" "}
            {breadcrumb.rowNumber})
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Ledger Entry Details
            </h1>
            <StatusPill
              label={details.kind}
              tone={details.kind === "ISSUE" ? "info" : "warning"}
            />
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {breadcrumb.articleCode} &bull; {breadcrumb.articleName} &bull;
            Unit: {breadcrumb.unitOfQuantity}
          </p>
        </div>

        {details.kind === "ISSUE" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 rounded-md text-xs print:hidden"
          >
            <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Print
          </Button>
        ) : null}
      </div>

      {/* ISSUE */}
      {details.kind === "ISSUE" ? (
        <div className="space-y-6">
          <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-foreground">
              Requisition Form
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Requisition No.</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {details.requisition.number}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Department</dt>
                <dd className="text-foreground">
                  {details.requisition.department}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Requester</dt>
                <dd className="text-foreground">
                  {details.requisition.requester}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Required Date</dt>
                <dd className="font-mono text-foreground">
                  {details.requisition.requiredDate
                    ? formatLedgerDate(details.requisition.requiredDate)
                    : "—"}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <dt className="text-muted-foreground">Purpose</dt>
                <dd className="text-foreground">
                  {details.requisition.purpose}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {details.requisition.signatures.map((sig, idx) => (
                <EntrySignatureCard
                  key={`${sig.role}-${idx}`}
                  label={`Requisition — ${sig.role}`}
                  signature={sig}
                />
              ))}
            </div>
          </section>

          <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Store Issue Voucher (SIV) —{" "}
                <span className="font-mono">{details.siv.number}</span>
              </h2>
              <p className="font-mono text-xs text-muted-foreground">
                Issued:{" "}
                {details.siv.issuedAt
                  ? formatLedgerDate(details.siv.issuedAt)
                  : "—"}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                    <th className="px-3 py-2">Article</th>
                    <th className="px-3 py-2 text-right">Requested</th>
                    <th className="px-3 py-2 text-right">Issued</th>
                    <th className="px-3 py-2">Nil Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {details.siv.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold">
                          {line.itemCode}
                        </span>{" "}
                        {line.itemName}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(line.requestedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.unitSymbol}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatTrimmedQuantity(line.issuedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.unitSymbol}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {line.nilReason || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <EntrySignatureCard
                label="Issuing Storekeeper"
                signature={details.siv.issuingSignature}
              />
              <EntrySignatureCard
                label="Countersigning Senior"
                signature={details.siv.countersigningSignature}
              />
            </div>
          </section>

          {details.collectionConfirmation ? (
            <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-foreground">
                Collection Confirmation
              </h2>
              <p className="text-xs text-foreground">
                Collected by{" "}
                <strong>{details.collectionConfirmation.collectedBy}</strong> on{" "}
                <span className="font-mono">
                  {formatLedgerDate(details.collectionConfirmation.collectedAt)}
                </span>
              </p>
              {details.collectionConfirmation.notes ? (
                <p className="text-xs text-muted-foreground">
                  {details.collectionConfirmation.notes}
                </p>
              ) : null}
              <EntrySignatureCard
                label="Collector Signature"
                signature={details.collectionConfirmation.signature}
              />
            </section>
          ) : null}

          <TimelineSection events={details.timeline} />
        </div>
      ) : null}

      {/* INTAKE */}
      {details.kind === "INTAKE" ? (
        <div className="space-y-6">
          <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-foreground">
              Receipt Summary ({details.srv.source})
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">SRV No.</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {details.srv.srvNumber || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Supplier / Donor</dt>
                <dd className="font-semibold text-foreground">
                  {details.srv.receivedFrom}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Phone / Email</dt>
                <dd className="text-foreground">
                  {[details.srv.supplierPhone, details.srv.supplierEmail]
                    .filter(Boolean)
                    .join(" • ") || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">TIN</dt>
                <dd className="font-mono text-foreground">
                  {details.srv.supplierTin || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">R.V. No.</dt>
                <dd className="font-mono text-foreground">
                  {details.srv.receiptVoucherNumber || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Delivery Note</dt>
                <dd className="font-mono text-foreground">
                  {details.srv.deliveryNoteNumber || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Invoice No. &amp; Date
                </dt>
                <dd className="font-mono text-foreground">
                  {details.srv.invoiceNumber || "—"}
                  {details.srv.invoiceDate
                    ? ` (${formatLedgerDate(details.srv.invoiceDate)})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">On Account Of</dt>
                <dd className="text-foreground">
                  {details.srv.onAccountOf || "—"}
                </dd>
              </div>
            </dl>
            {details.srv.remarks ? (
              <p className="rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">
                {details.srv.remarks}
              </p>
            ) : null}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                    <th className="px-3 py-2">Article</th>
                    <th className="px-3 py-2 text-right">Received</th>
                    <th className="px-3 py-2 text-right">Accepted</th>
                    <th className="px-3 py-2 text-right">Rejected</th>
                    <th className="px-3 py-2 text-right">Converted Qty</th>
                    <th className="px-3 py-2">Batch / Expiry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {details.srv.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold">
                          {line.itemCode}
                        </span>{" "}
                        {line.itemName}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(line.receivedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.receiptUnitSymbol}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(line.acceptedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.receiptUnitSymbol}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(line.rejectedQty, {
                          allowZero: true,
                        })}
                        {line.rejectionReason ? (
                          <span className="block text-[11px] text-muted-foreground">
                            {line.rejectionReason}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatTrimmedQuantity(line.convertedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.baseUnitSymbol}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {[
                          line.batchNumber,
                          line.expiryDate
                            ? formatLedgerDate(line.expiryDate)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <EntrySignatureCard
                label="Recorded By"
                signature={details.srv.recorderSignature}
              />
              <EntrySignatureCard
                label="Verified By"
                signature={details.srv.verifierSignature}
              />
            </div>
          </section>

          <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-foreground">
              Supporting Photographs
            </h2>
            <GroupedPhotoGallery photos={details.srv.photos} />
          </section>

          <TimelineSection events={details.timeline} />
        </div>
      ) : null}

      {/* MARKER */}
      {details.kind === "MARKER" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Ledger Marker Row
          </h2>
          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Recorded By</dt>
              <dd className="font-semibold text-foreground">
                {details.actorName}
                {details.actorRank ? ` (${details.actorRank})` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Timestamp</dt>
              <dd className="font-mono text-foreground">
                {formatLedgerDate(details.occurredAt)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Ledger Year</dt>
              <dd className="font-mono text-foreground">
                {details.ledgerYear}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2 pt-2">
            {details.previousPage ? (
              <Link
                to={`/storekeeper/stock/books/${encodeURIComponent(
                  details.previousPage.bookId,
                )}/pages/${details.previousPage.pageNumber}`}
                className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                Previous page ({details.previousPage.pageNumber})
              </Link>
            ) : null}
            {details.nextPage ? (
              <Link
                to={`/storekeeper/stock/books/${encodeURIComponent(
                  details.nextPage.bookId,
                )}/pages/${details.nextPage.pageNumber}`}
                className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                Next page ({details.nextPage.pageNumber})
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function TimelineSection({ events }: { events: EntryTimelineEvent[] }) {
  if (!events.length) return null;
  return (
    <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-foreground">
        History Timeline
      </h2>
      <ol className="space-y-2.5 border-l border-border pl-4 text-xs">
        {events.map((ev) => (
          <li key={ev.id} className="space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{ev.action}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {formatLedgerDate(ev.occurredAt)}
              </span>
            </div>
            <p className="text-muted-foreground">
              {ev.actorName}
              {ev.actorRank ? ` (${ev.actorRank})` : ""}
              {ev.note ? ` — ${ev.note}` : ""}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
