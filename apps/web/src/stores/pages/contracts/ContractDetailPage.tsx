/**
 * @file ContractDetailPage.tsx
 * @description Contract detail view with per-line delivery progress, receipts, photos, upload, close, and cancel actions.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Upload } from "lucide-react";
import { Link, useParams, useRouteLoaderData } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/admin/shared/StatusPill";
import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  cancelContract,
  closeContract,
  fetchContractDetail,
  getDocumentFileUrl,
  uploadContractDocumentPhoto,
} from "../../api/stores.stock.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { ContractDetail } from "../../types/stock.types";

const SENIOR_ROLES = new Set(["SENIOR_STORE_KEEPER"]);

/**
 * Renders `/storekeeper/contracts/:id` with line progress, linked receipts, photo gallery, and lifecycle actions.
 */
export function ContractDetailPage() {
  const { id } = useParams();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const isSenior = (rootData?.user?.roles ?? []).some((r) =>
    SENIOR_ROLES.has(r),
  );

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchContractDetail(id);
      setContract(detail);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load contract details.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !contract) return;

    setUploading(true);
    setError(null);
    try {
      await uploadContractDocumentPhoto(contract.id, file, {
        kind: "AWARD_LETTER",
        page: (contract.documents?.length ?? 0) + 1,
      });
      await loadDetail();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleCloseContract = async () => {
    if (!contract) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await closeContract(contract.id);
      setContract(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not close contract.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contract || !cancelReason.trim()) return;
    setActionBusy(true);
    setError(null);
    try {
      const updated = await cancelContract(contract.id, cancelReason.trim());
      setContract(updated);
      setCancelModalOpen(false);
      setCancelReason("");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not cancel contract.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading contract details...
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="mx-auto max-w-6xl space-y-3 rounded-md border border-border bg-card p-6 text-xs">
        <p className="text-destructive">{error ?? "Contract not found."}</p>
        <Link to="/storekeeper/contracts" className="text-primary underline">
          Back to Contracts
        </Link>
      </div>
    );
  }

  const hasPhoto =
    contract.hasPhoto === true || (contract.documents?.length ?? 0) > 0;
  const isOpen = contract.status === "ACTIVE";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link
            to="/storekeeper/contracts"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to Contracts
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-bold text-foreground">
              {contract.contractNumber}
            </h1>
            <StatusPill
              label={contract.status}
              tone={
                contract.status === "ACTIVE"
                  ? "success"
                  : contract.status === "CANCELLED"
                    ? "destructive"
                    : "warning"
              }
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Supplier:{" "}
            <strong className="text-foreground">{contract.supplierName}</strong>
            {contract.awardDate
              ? ` • Awarded ${formatLedgerDate(contract.awardDate)}`
              : ""}
            {contract.expiryDate
              ? ` • Expires ${formatLedgerDate(contract.expiryDate)}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSenior ? (
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted">
              <Upload aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{uploading ? "Uploading..." : "Upload photo"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploading}
                onChange={(e) => void handleUploadPhoto(e)}
                className="sr-only"
              />
            </label>
          ) : null}

          {isSenior && isOpen ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionBusy}
                onClick={() => void handleCloseContract()}
                className="h-9 rounded-md text-xs"
              >
                Close Contract
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={actionBusy}
                onClick={() => setCancelModalOpen(true)}
                className="h-9 rounded-md text-xs"
              >
                Cancel Contract
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {!hasPhoto ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/15 p-4 text-xs text-foreground"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
          />
          <div>
            <p className="font-semibold">
              Contract photo required before first receipt
            </p>
            <p className="mt-0.5 text-muted-foreground">
              The server requires at least one contract or award-letter photo to
              be attached before recording a receipt against this contract.
            </p>
          </div>
        </div>
      ) : null}

      {contract.cancelReason ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive">
          Cancelled reason: {contract.cancelReason}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Per-line delivery progress */}
      <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-foreground">
          Contract Lines &amp; Delivery Progress
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                <th scope="col" className="px-3 py-2">
                  Item
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Ordered
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Received
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Remaining
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Unit Price
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(contract.lines ?? []).map((line, idx) => {
                const received = line.receivedQuantity ?? 0;
                const remaining =
                  line.remainingQuantity ??
                  Math.max(0, line.orderedQuantity - received);
                return (
                  <tr key={line.id ?? idx}>
                    <td className="px-3 py-2.5">
                      <span className="font-mono font-semibold">
                        {line.itemCode ?? ""}
                      </span>{" "}
                      <span>{line.itemName ?? line.itemId}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatTrimmedQuantity(line.orderedQuantity, {
                        allowZero: true,
                      })}{" "}
                      {line.unitSymbol ?? ""}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatTrimmedQuantity(received, { allowZero: true })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatTrimmedQuantity(remaining, { allowZero: true })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatGhs(line.unitPrice) || "GHS 0.00"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Linked receipts */}
      <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-foreground">
          Receipts Against Contract
        </h2>
        {(contract.receipts ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No receipts recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-border text-xs">
            {contract.receipts.map((srv) => (
              <li
                key={srv.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <Link
                    to={`/storekeeper/receipts/${encodeURIComponent(srv.id)}`}
                    className="font-mono font-semibold text-primary hover:underline"
                  >
                    {srv.srvNumber}
                  </Link>
                  <span className="ml-3 text-muted-foreground">
                    {formatLedgerDate(srv.receiptDate)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {srv.totalValue !== undefined ? (
                    <span className="font-mono tabular-nums">
                      {formatGhs(srv.totalValue)}
                    </span>
                  ) : null}
                  <StatusPill label={srv.status} tone="info" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Photos */}
      <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-foreground">
          Attached Documents &amp; Photos
        </h2>
        {(contract.documents ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No photos uploaded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {contract.documents.map((doc) => {
              const url = getDocumentFileUrl(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedPhotoUrl(url)}
                  className="group space-y-2 rounded-md border border-border bg-background p-3 text-left hover:border-primary"
                >
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-md bg-muted/30">
                    <AuthenticatedImage
                      src={url}
                      alt={doc.description ?? doc.kind}
                      className="h-full w-full object-contain"
                      fallback={
                        <span className="text-xs text-muted-foreground">
                          Unable to load photo
                        </span>
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-medium">{doc.kind}</span>
                    <span className="text-muted-foreground">
                      {doc.pageNumber ? `Page ${doc.pageNumber}` : ""}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Cancel modal */}
      {cancelModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleCancelContract(e)}
            className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold">Cancel Contract</h2>
            <p className="text-xs text-muted-foreground">
              Provide a reason for cancelling{" "}
              <strong className="font-mono">{contract.contractNumber}</strong>.
            </p>
            <Input
              required
              placeholder="Reason for cancellation..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="h-9 rounded-md text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelModalOpen(false)}
              >
                Keep Open
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={actionBusy}
              >
                {actionBusy ? "Cancelling..." : "Confirm Cancel"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Fullscreen photo viewer */}
      {selectedPhotoUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setSelectedPhotoUrl(null)}
        >
          <div
            className="max-h-[85vh] max-w-4xl overflow-auto rounded-md bg-white p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <AuthenticatedImage
              src={selectedPhotoUrl}
              alt="Contract document full view"
              className="max-h-[75vh] w-auto object-contain"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelectedPhotoUrl(null)}
            className="mt-3 rounded-md text-xs"
          >
            Close viewer
          </Button>
        </div>
      ) : null}
    </div>
  );
}
