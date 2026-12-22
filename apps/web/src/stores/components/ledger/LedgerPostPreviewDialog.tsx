/**
 * @file LedgerPostPreviewDialog.tsx
 * @description Reusable ledger post-preview confirmation dialog with page/row placement, carry notice, signature preview, and irreversible warning.
 */
import { AlertTriangle, BookOpen } from "lucide-react";
import { Link } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { formatTrimmedQuantity } from "./ledger.format";
import type { LedgerPostPreview } from "../../types/srv.types";

interface LedgerPostPreviewDialogProps {
  open: boolean;
  title?: string;
  preview: LedgerPostPreview | null;
  loading: boolean;
  busy: boolean;
  signerName?: string;
  signerRank?: string | null;
  signatureImageUrl?: string | null;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function LedgerPostPreviewDialog({
  open,
  title = "Confirm & Post to Ledger",
  preview,
  loading,
  busy,
  signerName,
  signerRank,
  signatureImageUrl,
  confirmLabel = "Post to ledger",
  onConfirm,
  onClose,
}: LedgerPostPreviewDialogProps) {
  if (!open) return null;

  const hasSignature = Boolean(signatureImageUrl);
  const ledgerClosed = Boolean(preview?.ledgerClosed);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-md border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {preview?.voucherNumber ? (
            <span className="font-mono text-xs font-semibold text-muted-foreground">
              {preview.voucherNumber}
            </span>
          ) : null}
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Calculating ledger page and row placement...
          </p>
        ) : preview ? (
          <div className="space-y-3">
            {ledgerClosed ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
              >
                {preview.closedMessage ||
                  "Ledger closed: stock movement is locked until the new year is opened (LEDGER_CLOSED)."}
              </div>
            ) : null}

            {/* Per-line ledger placement */}
            <div className="space-y-2">
              {preview.lines.map((line) => {
                const rowRange =
                  line.startRow === line.endRow
                    ? `row ${line.startRow}`
                    : `rows ${line.startRow} to ${line.endRow}`;

                return (
                  <div
                    key={line.itemId}
                    className="space-y-1.5 rounded-md border border-border bg-background p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        <span className="font-mono">{line.itemCode}</span>{" "}
                        {line.itemName}
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {line.bookTitle}, page {line.pageNumber}, {rowRange}
                      </span>
                    </div>

                    {line.newPageWillBeOpened && line.carryFromPageNumber ? (
                      <div className="flex items-start gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 py-1.5 text-[11px] text-foreground">
                        <BookOpen
                          aria-hidden="true"
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        />
                        <span>
                          Page {line.carryFromPageNumber} is nearly full; page{" "}
                          {line.pageNumber} will be opened and the balance
                          carried.
                        </span>
                      </div>
                    ) : null}

                    {line.firstPageForArticle ? (
                      <p className="text-[11px] text-muted-foreground">
                        Opens first ledger page in {line.bookTitle} (page{" "}
                        {line.pageNumber}).
                      </p>
                    ) : null}

                    <div className="flex justify-between pt-1 font-mono text-[11px] tabular-nums">
                      <span className="text-muted-foreground">
                        Movement:{" "}
                        {line.quantityDelta >= 0
                          ? `+${formatTrimmedQuantity(line.quantityDelta, { allowZero: true })}`
                          : formatTrimmedQuantity(line.quantityDelta, {
                              allowZero: true,
                            })}{" "}
                        {line.unitSymbol}
                      </span>
                      <span className="font-semibold text-foreground">
                        Resulting balance:{" "}
                        {formatTrimmedQuantity(line.resultingBalance, {
                          allowZero: true,
                        })}{" "}
                        {line.unitSymbol}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Signature preview or missing-signature alert */}
        {hasSignature ? (
          <div className="space-y-1.5 rounded-md border border-border bg-background p-3 text-xs">
            <p className="text-muted-foreground">
              Your signature will be applied automatically
            </p>
            <p className="font-semibold text-foreground">
              {signerName ?? "Authorizing Officer"}
              {signerRank ? ` (${signerRank})` : ""}
            </p>
            <AuthenticatedImage
              src={signatureImageUrl!}
              alt="Signature preview"
              className="h-12 object-contain"
            />
          </div>
        ) : (
          <div
            role="alert"
            className="space-y-1.5 rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs"
          >
            <p className="font-semibold text-destructive">Signature required</p>
            <p className="text-muted-foreground">
              You do not have a saved signature yet. Upload your signature
              before writing to the ledger.
            </p>
            <Link
              to="/storekeeper/account"
              className="inline-block font-semibold text-primary underline"
            >
              Go to My account, Signature
            </Link>
          </div>
        )}

        {/* Red irreversible warning */}
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs font-medium text-destructive"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            This will be written into the ledger and cannot be reversed.
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-9 rounded-md text-xs"
          >
            Go back to review
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || loading || !hasSignature || ledgerClosed}
            onClick={onConfirm}
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            {busy ? "Posting..." : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
