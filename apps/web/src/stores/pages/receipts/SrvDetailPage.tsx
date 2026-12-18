/**
 * @file SrvDetailPage.tsx
 * @description SRV detail view with workflow tracker, returned-note banner, photo viewer, signatures, and cancel action.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { getDocumentFileUrl } from "../../api/stores.stock.api";
import { cancelSrv, fetchSrvDetail } from "../../api/stores.srv.api";
import type { SrvDetail } from "../../types/srv.types";

const TRACKER_STEPS = ["DRAFT", "PENDING_VERIFICATION", "POSTED"] as const;

/**
 * Renders `/storekeeper/receipts/:id`.
 */
export function SrvDetailPage() {
  const { id } = useParams();
  const [srv, setSrv] = useState<SrvDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSrvDetail(id);
      setSrv(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load SRV.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srv || !cancelReason.trim()) return;
    setBusy(true);
    try {
      const updated = await cancelSrv(srv.id, cancelReason.trim());
      setSrv(updated);
      setCancelOpen(false);
      setCancelReason("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not cancel SRV.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading receipt...
      </div>
    );
  }

  if (!srv) {
    return (
      <div className="mx-auto max-w-6xl rounded-md border border-border bg-card p-6 text-xs text-destructive">
        {error ?? "Receipt not found."}
      </div>
    );
  }

  const activeIdx = TRACKER_STEPS.indexOf(
    srv.status as (typeof TRACKER_STEPS)[number],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link
            to="/storekeeper/receipts"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Receipts
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="font-mono text-xl font-bold">
              {srv.srvNumber || "DRAFT"}
            </h1>
            <StatusPill label={srv.status} tone="info" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Source: {srv.source} &bull; Date:{" "}
            {formatLedgerDate(srv.receiptDate)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {srv.status === "RETURNED" ? (
            <Link
              to={`/storekeeper/receipts/new?draftId=${encodeURIComponent(srv.id)}`}
              className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground"
            >
              Edit and resubmit
            </Link>
          ) : null}
          {srv.status !== "POSTED" && srv.status !== "CANCELLED" ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setCancelOpen(true)}
              className="h-9 rounded-md text-xs"
            >
              Cancel SRV
            </Button>
          ) : null}
        </div>
      </div>

      {/* Tracker */}
      <ol className="grid grid-cols-3 gap-2">
        {TRACKER_STEPS.map((stepName, idx) => (
          <li
            key={stepName}
            className={
              idx <= activeIdx
                ? "rounded-md border border-primary bg-primary/10 p-3 text-center text-xs font-semibold text-foreground"
                : "rounded-md border border-border bg-card p-3 text-center text-xs text-muted-foreground"
            }
          >
            {stepName.replace("_", " ")}
          </li>
        ))}
      </ol>

      {srv.status === "RETURNED" ? (
        <div
          role="alert"
          className="rounded-md border border-amber-500/40 bg-amber-500/15 p-4 text-xs"
        >
          <p className="font-semibold">Returned by Verifier</p>
          <p className="mt-1">
            {srv.returnNote || "Please review and resubmit."}
          </p>
        </div>
      ) : null}

      {srv.status === "CANCELLED" ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
        >
          Cancelled: {srv.cancelReason || "No reason provided."}
        </div>
      ) : null}

      {/* Lines */}
      <section className="rounded-md border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">Lines</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/60">
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2 text-right">Accepted</th>
                <th className="px-3 py-2 text-right">Converted Base</th>
                <th className="px-3 py-2 text-right">Unit Cost</th>
                <th className="px-3 py-2 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(srv.lines ?? []).map((line, i) => (
                <tr key={line.id ?? i}>
                  <td className="px-3 py-2">
                    <span className="font-mono">{line.itemCode ?? ""}</span>{" "}
                    {line.itemName ?? line.itemId}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatTrimmedQuantity(line.acceptedQty, {
                      allowZero: true,
                    })}{" "}
                    {line.unitSymbol ?? ""}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatTrimmedQuantity(line.convertedBaseQty, {
                      allowZero: true,
                    })}{" "}
                    {line.baseUnitSymbol ?? ""}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatGhs(line.unitPrice) || "GHS 0.00"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatGhs(line.lineTotal) || "GHS 0.00"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Photos */}
      <section className="rounded-md border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">Attached Photos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(srv.documents ?? []).map((doc) => {
            const url = getDocumentFileUrl(doc.id);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setViewerUrl(url)}
                className="rounded-md border border-border p-2 text-left"
              >
                <AuthenticatedImage
                  src={url}
                  alt={doc.kind}
                  className="h-36 w-full object-contain"
                />
                <p className="mt-1 font-mono text-[11px]">{doc.kind}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Signatures & History */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-md border border-border bg-card p-5 text-xs">
          <h2 className="mb-3 text-sm font-semibold">Signatures</h2>
          <div className="space-y-3">
            {(srv.signatures ?? []).map((sig) => (
              <div
                key={sig.role}
                className="rounded-md border border-border bg-background p-3"
              >
                <p className="font-semibold">
                  {sig.role}: {sig.name}
                  {sig.rank ? ` (${sig.rank})` : ""}
                </p>
                {sig.signatureImageUrl ? (
                  <AuthenticatedImage
                    src={sig.signatureImageUrl}
                    alt={`${sig.role} signature`}
                    className="mt-2 h-14 object-contain"
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-border bg-card p-5 text-xs">
          <h2 className="mb-3 text-sm font-semibold">History Timeline</h2>
          <ul className="space-y-2">
            {(srv.history ?? []).map((ev) => (
              <li key={ev.id} className="border-b border-border pb-2">
                <p className="font-semibold">{ev.action}</p>
                <p className="text-muted-foreground">
                  {ev.actorName ?? "System"} &bull;{" "}
                  {formatLedgerDate(ev.createdAt)}
                </p>
                {ev.note ? <p className="mt-0.5">{ev.note}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {cancelOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => void handleCancel(e)}
            className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5"
          >
            <h2 className="text-sm font-semibold">Cancel SRV</h2>
            <Input
              required
              placeholder="Reason for cancellation..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="h-9 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelOpen(false)}
              >
                Keep
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={busy}
              >
                Confirm Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {viewerUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setViewerUrl(null)}
        >
          <AuthenticatedImage
            src={viewerUrl}
            alt="SRV document"
            className="max-h-[80vh] rounded bg-white p-2 object-contain"
          />
        </div>
      ) : null}
    </div>
  );
}
