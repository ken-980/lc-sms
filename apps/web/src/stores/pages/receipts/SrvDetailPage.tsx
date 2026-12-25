/**
 * @file SrvDetailPage.tsx
 * @description SRV detail view with normalized lines/photos, signature preview dialog, photo lightbox, and shadcn primitives.
 */
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Link, useNavigate, useParams, useRouteLoaderData } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { notify } from "@/components/toast/Notify";

import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import { LedgerPostPreviewDialog } from "@/stores/components/ledger/LedgerPostPreviewDialog";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  cancelSrv,
  fetchSrvDetail,
  postSrvToLedger,
  submitSrvForVerification,
} from "../../api/stores.srv.api";
import { fetchSrvPostPreview } from "../../api/stores.siv.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type {
  IntakePhotoKind,
  LedgerPostPreview,
  SrvDetail,
} from "../../types/srv.types";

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

type RawDocument = {
  id: string;
  kind: IntakePhotoKind;
  url?: string;
};

type RawEvent = {
  id: string;
  action: string;
  note?: string | null;
  createdAt: string;
  actor?: {
    id?: string;
    fullName?: string;
  } | null;
};

type RawSignature = {
  id?: string;
  role?: string;
  capacity?: string;
  name?: string;
  signerName?: string;
  signerRank?: string | null;
  signedAt?: string;
  isSnapshot?: boolean;
  signatureImageUrl?: string | null;
  imageUrl?: string | null;
  url?: string | null;
};

type RawSrvDetail = Omit<SrvDetail, "documents" | "signatures"> & {
  entrySource?: SrvDetail["source"];
  items?: RawSrvLine[];
  documents?: RawDocument[];
  events?: RawEvent[];
  signatures?: RawSignature[];
};

type SignaturePreviewState = {
  src: string;
  signerName: string;
  signerRank?: string | null;
  role?: string;
  signedAt?: string | null;
  isSnapshot?: boolean;
};

type PhotoLightboxState = {
  src: string;
  kind: string;
  id: string;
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

export function SrvDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;

  const [srv, setSrv] = useState<RawSrvDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [postPreview, setPostPreview] = useState<LedgerPostPreview | null>(
    null,
  );

  const [signaturePreview, setSignaturePreview] =
    useState<SignaturePreviewState | null>(null);
  const [photoLightbox, setPhotoLightbox] = useState<PhotoLightboxState | null>(
    null,
  );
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

        return {
          id: line.id ?? `line-${idx}`,
          itemCode: line.item?.code ?? line.itemCode ?? "—",
          itemName: line.item?.name ?? line.itemName ?? "",
          receivedQty: received,
          acceptedQty: accepted,
          convertedQty: converted,
          receiptUnitSymbol:
            line.receiptUnit?.code ?? line.receiptUnitSymbol ?? "",
          baseUnitSymbol:
            line.baseUnit?.code ??
            line.baseUnitSymbol ??
            line.receiptUnit?.code ??
            "",
        };
      });

      const rawDocs = Array.isArray(detail.documents)
        ? (detail.documents as unknown as RawDocument[])
        : [];

      const detailPhotos: NonNullable<SrvDetail["photos"]> = Array.isArray(
        detail.photos,
      )
        ? detail.photos
        : rawDocs.map((doc) => ({
            id: doc.id,
            kind: doc.kind as IntakePhotoKind,
            url:
              doc.url ??
              `/api/v1/stores/documents/${encodeURIComponent(doc.id)}/file`,
          }));

      setSrv({
        ...detail,
        source: detail.source ?? detail.entrySource ?? "CONTRACT_DELIVERY",
        lines: normalizedLines as unknown as SrvDetail["lines"],
        photos: detailPhotos,
        events: Array.isArray(detail.events) ? detail.events : [],
        warnings: Array.isArray(detail.warnings) ? detail.warnings : [],
        signatures: Array.isArray(detail.signatures)
          ? (detail.signatures as unknown as RawSignature[])
          : [],
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load receipt.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async () => {
    if (!srv) return;
    setBusy(true);
    setError(null);
    try {
      await submitSrvForVerification(srv.id);
      notify.success({
        title: "Submitted for verification",
        description: `${srv.srvNumber || "Receipt"} is now pending verification.`,
      });
      await load();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not submit SRV.";
      setError(msg);
      notify.error({ title: "Submit failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPostPreview = async () => {
    if (!srv) return;
    setPreviewOpen(true);
    setPreviewLoading(true);
    setError(null);
    try {
      const preview = await fetchSrvPostPreview(srv.id);
      setPostPreview(preview);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not load post preview.";
      setError(msg);
      notify.error({ title: "Preview failed", description: msg });
    } finally {
      setPreviewLoading(false);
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
        description: `${srv.srvNumber || "Receipt"} has been recorded.`,
      });
      await load();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not post SRV.";
      setError(msg);
      notify.error({ title: "Post failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelConfirm = async () => {
    if (!srv || !cancelReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await cancelSrv(srv.id, cancelReason.trim());
      setCancelOpen(false);
      notify.info({
        title: "SRV cancelled",
        description: `${srv.srvNumber || "Receipt"} was cancelled.`,
      });
      navigate("/storekeeper/receipts", { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not cancel SRV.";
      setError(msg);
      notify.error({ title: "Cancel failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Card className="mx-auto max-w-6xl border-border bg-card">
        <CardContent className="p-6 text-xs text-muted-foreground">
          Loading receipt details...
        </CardContent>
      </Card>
    );
  }

  if (!srv) {
    return (
      <div className="mx-auto max-w-6xl">
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/15"
        >
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Receipt unavailable</AlertTitle>
          <AlertDescription>{error ?? "Receipt not found."}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const lines = Array.isArray(srv.lines) ? srv.lines : [];
  const photos = Array.isArray(srv.photos) ? srv.photos : [];
  const events = Array.isArray(srv.events) ? srv.events : [];
  const warnings = Array.isArray(srv.warnings) ? srv.warnings : [];
  const signatures = Array.isArray(srv.signatures) ? srv.signatures : [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <Card className="border-border bg-card shadow-xs">
        <CardContent className="flex w-full flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <Link
              to="/storekeeper/receipts"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              Back to Receipts
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl font-bold text-foreground">
                {srv.srvNumber || "OPENING BALANCE"}
              </h1>
              <StatusPill label={srv.status} tone="neutral" />
            </div>
            <p className="text-xs text-muted-foreground">
              {srv.source} &bull; {srv.receivedFrom} &bull;{" "}
              {formatLedgerDate(srv.receiptDate)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {srv.status === "DRAFT" || srv.status === "RETURNED" ? (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void handleSubmit()}
                className="h-9 shrink-0 whitespace-nowrap bg-primary text-xs text-primary-foreground"
              >
                <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                Submit for verification
              </Button>
            ) : null}

            {srv.status === "PENDING_VERIFICATION" ? (
              <>
                <Button
                  size="sm"
                  className="h-9 shrink-0 whitespace-nowrap border border-highlight/50 bg-highlight/80 text-xs font-medium text-highlight-foreground hover:bg-highlight/90"
                >
                  <Link
                    to={`/storekeeper/receipts/verification/${encodeURIComponent(srv.id)}`}
                    className="inline-flex flex-row items-center gap-1.5 whitespace-nowrap"
                  >
                    <ShieldCheck
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>Verify &amp; Review</span>
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleOpenPostPreview()}
                  className="h-9 shrink-0 whitespace-nowrap bg-primary text-xs text-primary-foreground"
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="mr-1.5 h-3.5 w-3.5"
                  />
                  Post to ledger
                </Button>
              </>
            ) : null}

            {srv.status !== "POSTED" && srv.status !== "CANCELLED" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setCancelOpen(true)}
                className="h-9 shrink-0 whitespace-nowrap border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
              >
                <XCircle aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                Cancel SRV
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Alert
          variant="destructive"
          className="border-destructive/40 bg-destructive/15"
        >
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {srv.latestReturnNote ? (
        <Alert className="border-highlight/50 bg-highlight/20 text-highlight-foreground">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Returned for correction</AlertTitle>
          <AlertDescription>{srv.latestReturnNote}</AlertDescription>
        </Alert>
      ) : null}

      {/* Lines Table */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Line Items</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60">
                <TableHead>Article</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Accepted</TableHead>
                <TableHead className="text-right">Ledger Qty</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    No lines recorded.
                  </TableCell>
                </TableRow>
              ) : (
                lines.map((line, idx) => (
                  <TableRow key={line.id ?? `line-${idx}`}>
                    <TableCell className="text-xs">
                      <span className="font-mono font-semibold">
                        {line.itemCode ?? "—"}
                      </span>{" "}
                      {line.itemName ?? ""}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatTrimmedQuantity(
                        toFiniteNumber(line.receivedQty, 0),
                        {
                          allowZero: true,
                        },
                      )}{" "}
                      {line.receiptUnitSymbol ?? ""}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatTrimmedQuantity(
                        toFiniteNumber(line.acceptedQty, 0),
                        {
                          allowZero: true,
                        },
                      )}{" "}
                      {line.receiptUnitSymbol ?? ""}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {formatTrimmedQuantity(
                        toFiniteNumber(line.convertedQty, 0),
                        {
                          allowZero: true,
                        },
                      )}{" "}
                      {line.baseUnitSymbol ?? ""}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Attached Documents / Photos */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
              <FileText aria-hidden="true" className="h-4 w-4 text-primary" />
              Attached Documents
            </CardTitle>
            <Badge variant="secondary">{photos.length}</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {photos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No documents attached.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() =>
                      setPhotoLightbox({
                        src: photo.url,
                        kind: String(photo.kind),
                        id: photo.id,
                      })
                    }
                    className="group relative overflow-hidden rounded-md border border-border bg-muted/30 p-2 text-left transition hover:ring-2 hover:ring-ring"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px]"
                      >
                        {photo.kind}
                      </Badge>
                      <Eye
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground"
                      />
                    </div>
                    <AuthenticatedImage
                      src={photo.url}
                      alt={String(photo.kind)}
                      className="h-36 w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Signatures */}
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-semibold">Signatures</CardTitle>
            {warnings.length > 0 ? (
              <Badge className="border-warning/40 bg-warning/15 text-warning-foreground dark:text-warning">
                {warnings.length} flagged
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {signatures.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No signatures recorded yet.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {signatures.map((sig, idx) => {
                  const signerName =
                    sig.signerName || sig.name || sig.role || "Signer";
                  const sigUrl =
                    sig.signatureImageUrl || sig.imageUrl || sig.url || null;

                  return (
                    <li
                      key={sig.id ?? `${sig.role ?? "sig"}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-background p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {signerName}
                          </span>
                          {sig.role ? (
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px]"
                            >
                              {sig.role}
                            </Badge>
                          ) : null}
                          {sig.isSnapshot === false ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Account fallback
                            </Badge>
                          ) : null}
                        </div>
                        {sig.signerRank ? (
                          <p className="text-[11px] text-muted-foreground">
                            {sig.signerRank}
                          </p>
                        ) : null}
                        {sig.signedAt ? (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {formatLedgerDate(String(sig.signedAt))}
                          </p>
                        ) : null}
                      </div>

                      {sigUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSignaturePreview({
                              src: sigUrl,
                              signerName,
                              signerRank: sig.signerRank,
                              role: sig.role,
                              signedAt: sig.signedAt ?? null,
                              isSnapshot: sig.isSnapshot,
                            })
                          }
                          aria-label={`Preview signature for ${signerName}`}
                          className="flex h-12 w-28 shrink-0 cursor-pointer items-center justify-center rounded border border-border/80 bg-white px-2 py-1 transition hover:ring-2 hover:ring-ring dark:border-zinc-300 dark:bg-zinc-100"
                        >
                          <AuthenticatedImage
                            src={sigUrl}
                            alt={String(sig.role ?? "Signature")}
                            className="max-h-full max-w-full object-contain"
                          />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Audit Timeline */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Activity Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-xs text-muted-foreground">No events recorded.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-semibold text-foreground">
                      {ev.action}
                    </span>
                    {ev.note ? (
                      <span className="ml-2 text-muted-foreground">
                        {ev.note}
                      </span>
                    ) : null}
                    {ev.actor?.fullName ? (
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        by {ev.actor.fullName}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatLedgerDate(ev.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Signature Preview Dialog */}
      <Dialog
        open={Boolean(signaturePreview)}
        onOpenChange={(open) => {
          if (!open) setSignaturePreview(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {signaturePreview?.signerName ?? "Signature Preview"}
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2 font-mono text-xs">
              {signaturePreview?.role ? (
                <span>{signaturePreview.role}</span>
              ) : null}
              {signaturePreview?.signerRank ? (
                <span>&bull; {signaturePreview.signerRank}</span>
              ) : null}
              {signaturePreview?.signedAt ? (
                <span>
                  &bull; {formatLedgerDate(signaturePreview.signedAt)}
                </span>
              ) : null}
              {signaturePreview?.isSnapshot === false ? (
                <span>&bull; Account fallback</span>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          {signaturePreview ? (
            <div className="flex min-h-44 items-center justify-center rounded-md border border-border/80 bg-white p-6 dark:border-zinc-300 dark:bg-zinc-100">
              <AuthenticatedImage
                src={signaturePreview.src}
                alt={`Signature of ${signaturePreview.signerName}`}
                className="max-h-60 w-auto object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Attached Photo Lightbox */}
      <Dialog
        open={Boolean(photoLightbox)}
        onOpenChange={(open) => {
          if (!open) setPhotoLightbox(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm">
              {photoLightbox?.kind ?? "Document Preview"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {photoLightbox?.id}
            </DialogDescription>
          </DialogHeader>
          {photoLightbox ? (
            <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-md border border-border bg-muted/30 p-3">
              <AuthenticatedImage
                src={photoLightbox.src}
                alt={photoLightbox.kind}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Cancel SRV Confirmation */}
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this SRV?</AlertDialogTitle>
            <AlertDialogDescription>
              Provide a reason for cancelling{" "}
              <span className="font-mono font-semibold text-foreground">
                {srv.srvNumber || "this receipt"}
              </span>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            placeholder="Cancellation reason..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="h-9 text-xs"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep SRV</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || !cancelReason.trim()}
              onClick={() => void handleCancelConfirm()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Cancelling..." : "Confirm cancel"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Post-Preview Dialog */}
      <LedgerPostPreviewDialog
        open={previewOpen}
        preview={postPreview}
        loading={previewLoading}
        busy={busy}
        signerName={user?.fullName}
        signerRank={user?.rank}
        signatureImageUrl={resolvedSignatureUrl}
        hasSignature={hasSignatureOnFile}
        onConfirm={() => void handlePost()}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
