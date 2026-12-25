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
import type { IntakePhotoItem } from "../../types/srv.types";
import { notify } from "@/components/toast/Notify";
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

type RawSrvLine = {
  id?: string;
  quantityReceived?: string | number | null;
  quantityAccepted?: string | number | null;
  baseQuantityAccepted?: string | number | null;
  receivedQty?: string | number | null;
  acceptedQty?: string | number | null;
  convertedQty?: string | number | null;
  itemCode?: string;
  itemName?: string;
  receiptUnitSymbol?: string;
  baseUnitSymbol?: string;
  item?: { code?: string; name?: string };
  receiptUnit?: { code?: string; name?: string };
  baseUnit?: { code?: string; name?: string };
};

type RawSrvDetail = SrvDetail & {
  entrySource?: SrvDetail["source"];
  items?: RawSrvLine[];
  documents?: Array<{
    id: string;
    kind: IntakePhotoKind;
    url?: string;
  }>;
};

type RawPreviewLine = {
  folioId?: string;
  itemId?: string;
  ledgerType?: string;
  bookId?: string;
  bookName?: string;
  bookLabel?: string;
  pageId?: string | null;
  pageNumber?: number;
  rowNumber?: number;
  row?: number;
  entryType?: string;
  quantityIn?: number;
  quantityOut?: number;
  resultingBalance?: number;
  voucherLabel?: string;
  partyLabel?: string;
  purpose?: string;
};
type RawDocument = {
  id: string;
  kind: IntakePhotoKind;
  url?: string;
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
  const [hasAccountSignature, setHasAccountSignature] = useState<
    boolean | null
  >(null);

  const [busy, setBusy] = useState(false);

  const rawUser = user as
    | (typeof user & {
        signatureUrl?: string | null;
        hasSignature?: boolean;
        capabilities?: {
          canSign?: boolean;
          hasSignatureImage?: boolean;
        };
      })
    | undefined;

  const hasSignatureOnFile = Boolean(
    rawUser?.capabilities?.hasSignatureImage ?? rawUser?.hasSignature,
  );
  const resolvedSignatureUrl =
    rawUser?.signatureImageUrl ||
    rawUser?.signatureUrl ||
    (hasSignatureOnFile ? "/api/v1/account/signature/image" : undefined);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = (await fetchSrvDetail(id)) as RawSrvDetail;
      const rawItems = Array.isArray(detail.items)
        ? detail.items
        : Array.isArray(detail.lines)
          ? (detail.lines as unknown as RawSrvLine[])
          : [];

      const normalizedLines = rawItems.map((line, idx) => {
        const received = toFiniteNumber(
          line.receivedQty ?? line.quantityReceived,
          0,
        );
        const accepted = toFiniteNumber(
          line.acceptedQty ?? line.quantityAccepted,
          0,
        );
        const converted = toFiniteNumber(
          line.convertedQty ?? line.baseQuantityAccepted,
          accepted,
        );
        const receiptUnitSymbol =
          line.receiptUnit?.code ?? line.receiptUnitSymbol ?? "";
        const baseUnitSymbol =
          line.baseUnit?.code ?? line.baseUnitSymbol ?? receiptUnitSymbol;

        return {
          id: line.id ?? `line-${idx}`,
          itemCode: line.item?.code ?? line.itemCode ?? "—",
          itemName: line.item?.name ?? line.itemName ?? "",
          receivedQty: received,
          acceptedQty: accepted,
          convertedQty: converted,
          receiptUnitSymbol,
          baseUnitSymbol,
        };
      });

      const detailPhotos: IntakePhotoItem[] = Array.isArray(detail.photos)
        ? detail.photos
        : Array.isArray(detail.documents)
          ? (detail.documents as unknown as RawDocument[]).map((doc) => ({
              id: doc.id,
              kind: doc.kind,
              url:
                doc.url ??
                `/api/v1/stores/documents/${encodeURIComponent(doc.id)}/file`,
            }))
          : [];

      const normalizedDetail: SrvDetail = {
        ...detail,
        source: detail.source ?? detail.entrySource ?? "CONTRACT_DELIVERY",
        lines: normalizedLines as unknown as SrvDetail["lines"],
        photos: detailPhotos,
        warnings: Array.isArray(detail.warnings) ? detail.warnings : [],
      };

      setSrv(normalizedDetail);
      if (detailPhotos.length > 0) {
        setActiveTab(detailPhotos[0].kind);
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
      const rawPreview = preview as unknown as {
        lines?: RawPreviewLine[];
        [key: string]: unknown;
      };

      const normalizedLines = Array.isArray(rawPreview.lines)
        ? rawPreview.lines.map((line) => {
            const bookLabel = line.bookName ?? line.bookLabel ?? "Ledger Book";
            const rowNumber = line.rowNumber ?? line.row ?? 0;
            const movementLabel =
              line.entryType === "RECEIPT"
                ? `+${line.quantityIn ?? 0} in`
                : line.entryType === "ISSUE"
                  ? `-${line.quantityOut ?? 0} out`
                  : undefined;

            return {
              ...line,
              bookName: bookLabel,
              bookLabel,
              rowNumber,
              row: rowNumber,
              movementLabel,
            };
          })
        : [];

      const normalizedPreview = {
        ...preview,
        lines: normalizedLines as unknown as LedgerPostPreview["lines"],
      };

      setPostPreview(normalizedPreview);

      const res = await fetch("/api/v1/account/signature", {
        credentials: "include",
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          data?: { hasSignature?: boolean; url?: string; imageUrl?: string };
          hasSignature?: boolean;
          url?: string;
          imageUrl?: string;
        } | null;
        const payload = data?.data ?? data;
        const exists = Boolean(
          payload?.hasSignature ?? payload?.url ?? payload?.imageUrl,
        );
        setHasAccountSignature(exists);
      } else if (res.status === 404) {
        setHasAccountSignature(false);
      }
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
      setReturnOpen(false);
      notify.info({
        title: "SRV returned to storekeeper",
        description: `${srv.srvNumber || "Receipt"} was sent back with your note.`,
      });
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
      setPreviewOpen(false);
      notify.success({
        title: "SRV posted to ledger",
        description: `${srv.srvNumber || "Receipt"} has been recorded and cannot be reversed.`,
      });
      navigate(`/storekeeper/receipts/${encodeURIComponent(srv.id)}`, {
        replace: true,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Could not post SRV.";
      setError(message);
      notify.error({
        title: "Failed to post SRV",
        description: message,
      });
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

  const lines = Array.isArray(srv.lines) ? srv.lines : [];
  const warnings = Array.isArray(srv.warnings) ? srv.warnings : [];
  const photos = Array.isArray(srv.photos) ? srv.photos : [];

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
                {lines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-2.5 py-6 text-center text-muted-foreground"
                    >
                      No line items attached to this receipt.
                    </td>
                  </tr>
                ) : (
                  lines.map((line, idx) => (
                    <tr key={line.id ?? `line-${idx}`}>
                      <td className="px-2.5 py-2 text-foreground">
                        <span className="font-mono font-semibold">
                          {line.itemCode ?? "—"}
                        </span>{" "}
                        {line.itemName ?? ""}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(
                          toFiniteNumber(line.receivedQty, 0),
                          { allowZero: true },
                        )}{" "}
                        {line.receiptUnitSymbol ?? ""}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                        {formatTrimmedQuantity(
                          toFiniteNumber(line.acceptedQty, 0),
                          { allowZero: true },
                        )}{" "}
                        {line.receiptUnitSymbol ?? ""}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatTrimmedQuantity(
                          toFiniteNumber(line.convertedQty, 0),
                          { allowZero: true },
                        )}{" "}
                        {line.baseUnitSymbol ?? ""}
                      </td>
                    </tr>
                  ))
                )}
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
        signatureImageUrl={resolvedSignatureUrl}
        hasSignature={hasAccountSignature ?? Boolean(resolvedSignatureUrl)}
        onConfirm={() => void handlePost()}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
