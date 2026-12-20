/**
 * @file SrvVerificationReviewPage.tsx
 * @description Split-view SRV verification page with contract comparison, tabbed photo viewer, warnings, return modal, and signature-preview confirmation dialog.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Link, useNavigate, useParams, useRouteLoaderData } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  fetchContractDetail,
  getDocumentFileUrl,
} from "../../api/stores.stock.api";
import {
  fetchSrvDetail,
  postSrvToLedger,
  returnSrvToStorekeeper,
} from "../../api/stores.srv.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { ContractDetail, StoredDocument } from "../../types/stock.types";
import type { SrvDetail } from "../../types/srv.types";

type DocTab = "CONTRACT" | "TAX_INVOICE" | "DELIVERY_NOTE";

/**
 * Renders `/storekeeper/receipts/verification/:id`.
 */
export function SrvVerificationReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;
  const hasSavedSignature = Boolean(user?.signatureImageUrl);

  const [srv, setSrv] = useState<SrvDetail | null>(null);
  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DocTab>("TAX_INVOICE");
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnNote, setReturnNote] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchSrvDetail(id);
      setSrv(detail);
      if (detail.contractId) {
        const cDetail = await fetchContractDetail(detail.contractId).catch(
          () => null,
        );
        setContract(cDetail);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load SRV for review.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const tabDocs = useMemo<StoredDocument[]>(() => {
    if (!srv) return [];
    if (activeTab === "CONTRACT") {
      return (contract?.documents ?? []).filter(
        (d) => d.kind === "CONTRACT" || d.kind === "AWARD_LETTER",
      );
    }
    return (srv.documents ?? []).filter((d) => d.kind === activeTab);
  }, [srv, contract, activeTab]);

  const warnings = useMemo(() => {
    if (!srv) return [];
    const list: { code: string; message: string }[] = (srv.warnings ?? []).map(
      (w) => ({ code: w.code, message: w.message }),
    );
    if (
      srv.source === "CONTRACT_DELIVERY" &&
      !(srv.documents ?? []).some((d) => d.kind === "TAX_INVOICE")
    ) {
      list.push({
        code: "MISSING_PHOTO",
        message: "No Tax invoice photo is attached to this receipt.",
      });
    }
    if (srv.invoice) {
      const sum = srv.invoice.taxExclusiveTotal + srv.invoice.vatAmount;
      if (Math.abs(sum - srv.invoice.invoiceTotal) > 0.01) {
        list.push({
          code: "TOTALS_MISMATCH",
          message: `Tax-exclusive + VAT (${formatGhs(sum)}) differs from invoice total (${formatGhs(srv.invoice.invoiceTotal)}).`,
        });
      }
    }
    return list;
  }, [srv]);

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

  const totalValue =
    srv.totalValue ??
    srv.estimatedCostTotal ??
    srv.lines.reduce((s, l) => s + (l.lineTotal || 0), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" to="/storekeeper/receipts/verification">
            <ArrowLeft className="h-3.5 w-3.5"/>
            Back to Verification Queue
          </Link>
          <h1 className="font-mono text-xl font-bold">
            Review {srv.srvNumber || "DRAFT"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {srv.source} &bull; {srv.receivedFrom} &bull;{" "}
            {formatLedgerDate(srv.receiptDate)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={() => setReturnOpen(true)}
            size="sm"
            type="button"
            variant="outline"
            className="h-9 rounded-md text-xs"
          >
            Return to storekeeper
          </Button>
          <Button
            onClick={() => setConfirmOpen(true)}
            size="sm"
            type="button"
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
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

      {/* Split view */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: SRV vs Contract */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">
            Delivery vs. Contract Comparison
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/60">
                  <th className="px-2.5 py-2">Item</th>
                  <th className="px-2.5 py-2 text-right">Ordered</th>
                  <th className="px-2.5 py-2 text-right">Received Before</th>
                  <th className="px-2.5 py-2 text-right">This Delivery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {srv.lines.map((line, i) => {
                  const cLine = contract?.lines?.find(
                    (cl) => cl.itemId === line.itemId,
                  );
                  return (
                    <tr key={line.id ?? i}>
                      <td className="px-2.5 py-2">
                        <span className="font-mono">{line.itemCode ?? ""}</span>{" "}
                        {line.itemName ?? line.itemId}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {cLine
                          ? formatTrimmedQuantity(cLine.orderedQuantity, {
                              allowZero: true,
                            })
                          : "—"}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {cLine
                          ? formatTrimmedQuantity(cLine.receivedQuantity ?? 0, {
                              allowZero: true,
                            })
                          : "—"}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatTrimmedQuantity(line.acceptedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.unitSymbol ?? ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between border-t border-border pt-3 text-xs">
            <span className="text-muted-foreground">Total Value</span>
            <strong className="font-mono text-sm tabular-nums">
              {formatGhs(totalValue) || "GHS 0.00"}
            </strong>
          </div>
        </section>

        {/* Right: Tabbed photo viewer + warnings */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          {warnings.length > 0 ? (
            <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 p-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600"/>
                Warnings ({warnings.length})
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {warnings.map((w, idx) => (
                  <li key={`${w.code}-${idx}`}>
                    <span className="font-mono font-medium">{w.code}:</span>{" "}
                    {w.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex gap-2 border-b border-border pb-2">
            {(
              [
                ["CONTRACT", "Contract"],
                ["TAX_INVOICE", "Tax invoice"],
                ["DELIVERY_NOTE", "Delivery note"],
              ] as [DocTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={
                  activeTab === key
                    ? "rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                    : "rounded-md border border-border bg-background px-3 py-1.5 text-xs hover:bg-muted"
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {tabDocs.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No {activeTab.toLowerCase().replace("_", " ")} photos attached.
              </p>
            ) : (
              tabDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="overflow-hidden rounded-md border border-border bg-muted/20 p-2"
                >
                  <AuthenticatedImage
                    alt={doc.kind}
                    className="max-h-96 w-full object-contain"
                    src={getDocumentFileUrl(doc.id)}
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
            <h2 className="text-sm font-semibold">Return to Storekeeper</h2>
            <p className="text-xs text-muted-foreground">
              A note explaining what must be corrected is required.
            </p>
            <Input
              onChange={(e) => setReturnNote(e.target.value)}
              placeholder="Reason / correction note..."
              required
              value={returnNote}
              className="h-9 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                onClick={() => setReturnOpen(false)}
                size="sm"
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={busy} size="sm" type="submit">
                Return SRV
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Confirmation Dialog with Signature Preview */}
      {confirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold">Confirm &amp; Post to Ledger</h2>
            <dl className="grid grid-cols-2 gap-2 rounded-md border border-border bg-background p-3 text-xs">
              <div>
                <dt className="text-muted-foreground">SRV Number</dt>
                <dd className="font-mono font-semibold">{srv.srvNumber}</dd>
              </div>
              <div className="text-right">
                <dt className="text-muted-foreground">Total Value</dt>
                <dd className="font-mono font-semibold">
                  {formatGhs(totalValue) || "GHS 0.00"}
                </dd>
              </div>
            </dl>

            {hasSavedSignature ? (
              <div className="space-y-2 rounded-md border border-border bg-background p-3 text-xs">
                <p className="text-muted-foreground">
                  Your signature will be applied automatically
                </p>
                <p className="font-semibold">
                  {user?.fullName ?? "Verifier"}
                  {user?.rank ? ` (${user.rank})` : ""}
                </p>
                <AuthenticatedImage
                  alt="Verifier signature preview"
                  className="h-14 object-contain"
                  src={user?.signatureImageUrl}
                />
              </div>
            ) : (
              <div
                role="alert"
                className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/15 p-3 text-xs"
              >
                <p className="font-semibold">Signature required</p>
                <p>
                  You do not have a saved signature yet. Upload your signature
                  before posting this receipt to the ledger.
                </p>
                <Link className="inline-block font-semibold text-primary underline" to="/storekeeper/account">
                  Go to My account, Signature
                </Link>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                onClick={() => setConfirmOpen(false)}
                size="sm"
                type="button"
                variant="outline"
              >
                Go back to review
              </Button>
              <Button
                disabled={!hasSavedSignature || busy}
                onClick={() => void handlePost()}
                size="sm"
                type="button"
              >
                {busy ? "Posting..." : "Post to ledger"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}