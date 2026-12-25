/**
 * @file LedgerPostPreviewDialog.tsx
 * @description Reusable ledger post-preview confirmation dialog with page/row placement, carry notice, signature preview, and irreversible warning.
 */
import { AlertTriangle, BookOpen } from "lucide-react";
import { Link } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  hasSignature?: boolean;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

type RawPreviewLine = {
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  bookTitle?: string;
  bookName?: string;
  pageNumber?: number;
  startRow?: number;
  endRow?: number;
  rowNumber?: number;
  entryType?: string;
  quantityIn?: number | string;
  quantityOut?: number | string;
  quantityDelta?: number | string;
  resultingBalance?: number | string;
  unitSymbol?: string;
  newPageWillBeOpened?: boolean;
  carryFromPageNumber?: number;
  firstPageForArticle?: boolean;
};

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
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
  hasSignature: hasSignatureProp,
  confirmLabel = "Post to ledger",
  onConfirm,
  onClose,
}: LedgerPostPreviewDialogProps) {
  const hasSignature = Boolean(hasSignatureProp || signatureImageUrl);
  const ledgerClosed = Boolean(preview?.ledgerClosed);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto border-border bg-card">
        <DialogHeader className="border-b border-border pb-3 text-left">
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="text-sm font-semibold text-foreground">
              {title}
            </DialogTitle>
            {preview?.voucherNumber ? (
              <span className="font-mono text-xs font-semibold text-muted-foreground">
                {preview.voucherNumber}
              </span>
            ) : null}
          </div>
          <DialogDescription className="sr-only">
            Review ledger page and row placement, signer signature, and posting
            confirmation.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Calculating ledger page and row placement...
          </p>
        ) : preview ? (
          <div className="space-y-3">
            {ledgerClosed ? (
              <Alert
                variant="destructive"
                className="border-destructive/40 bg-destructive/15 text-xs text-destructive"
              >
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  {preview.closedMessage ||
                    "Ledger closed: stock movement is locked until the new year is opened (LEDGER_CLOSED)."}
                </AlertDescription>
              </Alert>
            ) : null}

            {/* Per-line ledger placement */}
            <div className="space-y-2">
              {(preview.lines ?? []).map((rawLine, idx) => {
                const line = rawLine as unknown as RawPreviewLine;

                const startRow = line.startRow ?? line.rowNumber;
                const endRow = line.endRow ?? line.rowNumber;
                const rowRange =
                  startRow === undefined && endRow === undefined
                    ? "row —"
                    : startRow === endRow
                      ? `row ${startRow}`
                      : `rows ${startRow} to ${endRow}`;

                const bookLabel = line.bookTitle ?? line.bookName ?? "Ledger";
                const delta =
                  line.quantityDelta !== undefined
                    ? toFiniteNumber(line.quantityDelta, 0)
                    : line.entryType === "ISSUE"
                      ? -toFiniteNumber(line.quantityOut, 0)
                      : toFiniteNumber(line.quantityIn, 0);
                const resultingBalance = toFiniteNumber(
                  line.resultingBalance,
                  0,
                );
                const unit = line.unitSymbol ?? "";

                return (
                  <div
                    key={line.itemId ?? `preview-line-${idx}`}
                    className="space-y-1.5 rounded-md border border-border bg-background p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {line.itemCode ? (
                          <span className="font-mono">{line.itemCode}</span>
                        ) : null}{" "}
                        {line.itemName ?? ""}
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {bookLabel}, page {line.pageNumber ?? "—"}, {rowRange}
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
                        Opens first ledger page in {bookLabel} (page{" "}
                        {line.pageNumber}).
                      </p>
                    ) : null}

                    <div className="flex justify-between pt-1 font-mono text-[11px] tabular-nums">
                      <span className="text-muted-foreground">
                        Movement:{" "}
                        {delta >= 0
                          ? `+${formatTrimmedQuantity(delta, { allowZero: true })}`
                          : formatTrimmedQuantity(delta, {
                              allowZero: true,
                            })}{" "}
                        {unit}
                      </span>
                      <span className="font-semibold text-foreground">
                        Resulting balance:{" "}
                        {formatTrimmedQuantity(resultingBalance, {
                          allowZero: true,
                        })}{" "}
                        {unit}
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
            {signatureImageUrl ? (
              <div className="inline-flex h-14 min-w-32 items-center justify-center rounded border border-border/80 bg-white px-3 py-1.5 dark:border-zinc-300 dark:bg-zinc-100">
                <AuthenticatedImage
                  src={signatureImageUrl}
                  alt="Signature preview"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            ) : null}
          </div>
        ) : (
          <Alert
            variant="destructive"
            className="border-destructive/40 bg-destructive/15 text-xs"
          >
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="font-semibold text-destructive">
              Signature required
            </AlertTitle>
            <AlertDescription className="space-y-1.5">
              <p className="text-muted-foreground">
                You do not have a saved signature yet. Upload your signature
                before writing to the ledger.
              </p>
              <Link
                to="/storekeeper/account"
                onClick={onClose}
                className="inline-block font-semibold text-primary underline"
              >
                Go to My account, Signature
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {/* Red irreversible warning */}
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/15 text-xs font-medium text-destructive"
        >
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            This will be written into the ledger and cannot be reversed.
          </AlertDescription>
        </Alert>

        <DialogFooter className="gap-2 pt-1 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
