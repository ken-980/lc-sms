/**
 * @file SrvVerificationReviewPage.tsx
 * @description Split-view SRV verification page with multi-kind photo tabs, return modal, and post-preview dialog.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Link, useNavigate, useParams, useRouteLoaderData } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import { LedgerPostPreviewDialog } from "@/stores/components/ledger/LedgerPostPreviewDialog";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  fetchSrvDetail,
  postSrvToLedger,
  returnSrvToStorekeeper,
} from "../../api/stores.srv.api";
import { fetchSrvPostPreview } from "../../api/stores.siv.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type {
  IntakePhotoKind,
  LedgerPostPreview,
  SrvDetail,
} from "../../types/srv.types";

const PHOTO_TABS: { kind: IntakePhotoKind; label: string }[] = [
  { kind: "CONTRACT", label: "Contract" },
  { kind: "TAX_INVOICE", label: "Tax invoice" },
  { kind: "DELIVERY_NOTE", label: "Delivery note" },
  { kind: "DONATION_LETTER", label: "Donation letter" },
  { kind: "ITEM_PHOTO", label: "Item pictures" },
  { kind: "OTHER", label: "Other" },
];

export function SrvVerificationReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;

  const [srv, setSrv] = useState<SrvDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<IntakePhotoKind>("TAX_INVOICE");
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnNote, setReturnNote] = useState("");

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [postPreview, setPostPreview] = useState<LedgerPostPreview | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchSrvDetail(id);
      setSrv(detail);
      const photos = detail.photos ?? [];
      if (photos.length > 0) {
        setActiveTab(photos[0].kind);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load receipt.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabPhotos = useMemo(
    () => (srv?.photos ?? []).filter((p) => p.kind === activeTab),
    [srv, activeTab],
  );

  const handleOpenDoneDialog = async () => {
    if (!srv) return;
    setPreviewOpen(true);
    setPreviewLoading(true);
    setError(null);
    try {
      const preview = await fetchSrvPostPreview(srv.id);
      setPostPreview(preview);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not load post preview.",
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srv || !returnNote.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await returnSrvToStorekeeper(srv.id, returnNote.trim());
      navigate("/storekeeper/receipts/verification", { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not return SRV.");
    } finally {
      setBusy(false);
    }
  };

  const handlePost = async () => {
    if (!srv) return;
    setBusy(true);
    setError(null);
    try {
      await postSrvToLedger(srv.id);
      navigate(`/storekeeper/receipts/${encodeURIComponent(srv.id)}`, {
        replace: true,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not post SRV.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading review workspace...
      </div>
    );
  }

  if (!srv) {
    return (
      <div className="mx-auto max-w-7xl rounded-md border border-border bg-card p-6 text-xs text-destructive">
        {error ?? "Receipt not found."}
      </div>
    );
  }

  const warnings = srv.warnings ?? [];
  const photos = srv.photos ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link
            to="/storekeeper/receipts/verification"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to Verification Queue
          </Link>
          <h1 className="font-mono text-xl font-bold text-foreground">
            Review {srv.srvNumber || "OPENING BALANCE"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {srv.source} &bull; {srv.receivedFrom} &bull;{" "}
            {formatLedgerDate(srv.receiptDate)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReturnOpen(true)}
            className="h-9 rounded-md text-xs"
          >
            Return to storekeeper
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleOpenDoneDialog()}
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            <CheckCircle2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Done
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: SRV Quantities Summary */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Intake Quantities
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                  <th className="px-2.5 py-2">Article</th>
                  <th className="px-2.5 py-2 text-right">Received</th>
                  <th className="px-2.5 py-2 text-right">Accepted</th>
                  <th className="px-2.5 py-2 text-right">Ledger Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {srv.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="px-2.5 py-2 text-foreground">
                      <span className="font-mono font-semibold">
                        {line.itemCode}
                      </span>{" "}
                      {line.itemName}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      {formatTrimmedQuantity(line.receivedQty, {
                        allowZero: true,
                      })}{" "}
                      {line.receiptUnitSymbol}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                      {formatTrimmedQuantity(line.acceptedQty, {
                        allowZero: true,
                      })}{" "}
                      {line.receiptUnitSymbol}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                      {formatTrimmedQuantity(line.convertedQty, {
                        allowZero: true,
                      })}{" "}
                      {line.baseUnitSymbol}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Multi-kind Photo Viewer + Warnings */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          {warnings.length > 0 ? (
            <div className="space-y-1.5 rounded-md border border-border bg-muted/60 p-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <AlertTriangle
                    aria-hidden="true"
                    className="h-4 w-4 text-destructive"
                  />
                  Warnings
                </p>
                <StatusPill
                  label={`${warnings.length} flagged`}
                  tone="warning"
                />
              </div>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {warnings.map((w, idx) => (
                  <li key={`${w.code}-${idx}`}>{w.message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
            {PHOTO_TABS.map(({ kind, label }) => {
              const count = photos.filter((p) => p.kind === kind).length;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setActiveTab(kind)}
                  className={
                    activeTab === kind
                      ? "rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                      : "rounded-md border border-border bg-background px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                  }
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {tabPhotos.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No photos attached for this tab.
              </p>
            ) : (
              tabPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-md border border-border bg-muted/30 p-2"
                >
                  <AuthenticatedImage
                    src={photo.url}
                    alt={photo.kind}
                    className="max-h-96 w-full object-contain"
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Return Modal */}
      {returnOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleReturn(e)}
            className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-foreground">
              Return to Storekeeper
            </h2>
            <p className="text-xs text-muted-foreground">
              A note explaining what must be corrected is required.
            </p>
            <Input
              required
              placeholder="Correction note..."
              value={returnNote}
              onChange={(e) => setReturnNote(e.target.value)}
              className="h-9 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReturnOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={busy}>
                Return SRV
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Post-Preview Confirmation Dialog */}
      <LedgerPostPreviewDialog
        open={previewOpen}
        preview={postPreview}
        loading={previewLoading}
        busy={busy}
        signerName={user?.fullName}
        signerRank={user?.rank}
        signatureImageUrl={user?.signatureImageUrl}
        onConfirm={() => void handlePost()}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
