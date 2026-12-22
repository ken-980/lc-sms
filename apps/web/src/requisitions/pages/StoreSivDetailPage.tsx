/**
 * @file StoreSivDetailPage.tsx
 * @description SIV detail view with LedgerPostPreviewDialog before countersigning or issuing to the ledger.
 */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { useParams, useRouteLoaderData } from "react-router";
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import { LedgerPostPreviewDialog } from "@/stores/components/ledger/LedgerPostPreviewDialog";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  countersignSiv,
  // fetchSivPostPreview,
  issueSivToLedger,
} from "@/stores/api/stores.srv.api";
import { fetchSivPostPreview } from "@/stores/api/stores.siv.api";
import type { StoresSessionLoaderData } from "@/stores/types/auth.types.stores";
import type { LedgerPostPreview } from "@/stores/types/srv.types";

type SivActionKind = "COUNTERSIGN" | "ISSUE";

interface SivLine {
  id: string;
  itemCode: string;
  itemName: string;
  unitSymbol: string;
  requestedQty: number;
  issuedQty: number;
  nilReason?: string | null;
}

interface SivDetail {
  id: string;
  sivNumber: string;
  status: string;
  departmentName?: string | null;
  departmentShortName?: string | null;
  createdAt: string;
  lines: SivLine[];
}

export function StoreSivDetailPage() {
  const { sivId, id } = useParams();
  const resolvedId = sivId ?? id ?? "";

  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;
  const roles = user?.roles ?? [];
  const isSenior = roles.includes("SENIOR_STORE_KEEPER");
  const isStorekeeper =
    roles.includes("STORE_KEEPER") || roles.includes("SENIOR_STORE_KEEPER");

  const [siv, setSiv] = useState<SivDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Post-preview dialog state
  const [pendingAction, setPendingAction] = useState<SivActionKind | null>(
    null,
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [postPreview, setPostPreview] = useState<LedgerPostPreview | null>(
    null,
  );
  const [actionBusy, setActionBusy] = useState(false);

  const loadSiv = useCallback(async () => {
    if (!resolvedId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await unwrapData<SivDetail>({
        url: `${API_V1_PREFIX}/stores/sivs/${encodeURIComponent(resolvedId)}`,
        method: "GET",
      });
      setSiv(detail);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load SIV details.",
      );
    } finally {
      setLoading(false);
    }
  }, [resolvedId]);

  useEffect(() => {
    void loadSiv();
  }, [loadSiv]);

  const openPreviewForAction = async (action: SivActionKind) => {
    if (!resolvedId) return;
    setPendingAction(action);
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPostPreview(null);
    setError(null);
    try {
      const preview = await fetchSivPostPreview(resolvedId);
      setPostPreview(preview);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load SIV ledger post preview.",
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!resolvedId || !pendingAction) return;
    setActionBusy(true);
    setError(null);
    try {
      if (pendingAction === "COUNTERSIGN") {
        await countersignSiv(resolvedId);
      } else {
        await issueSivToLedger(resolvedId);
      }
      setPreviewOpen(false);
      setPendingAction(null);
      await loadSiv();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : pendingAction === "COUNTERSIGN"
            ? "Could not countersign SIV."
            : "Could not issue SIV to ledger.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading SIV details...
      </div>
    );
  }

  if (!siv) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-5xl rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
      >
        {error ?? "SIV not found."}
      </div>
    );
  }

  const canCountersign = isSenior && siv.status === "PENDING_COUNTERSIGNATURE";
  const canIssue =
    isStorekeeper &&
    (siv.status === "COUNTERSIGNED" || siv.status === "READY_TO_ISSUE");

  const dialogTitle =
    pendingAction === "COUNTERSIGN"
      ? "Countersign & Preview Ledger Posting"
      : "Issue SIV & Post to Ledger";
  const dialogConfirmLabel =
    pendingAction === "COUNTERSIGN"
      ? "Countersign SIV"
      : "Issue & post to ledger";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-bold text-foreground">
              {siv.sivNumber}
            </h1>
            <StatusPill
              label={siv.status}
              tone={siv.status === "ISSUED" ? "success" : "warning"}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Department:{" "}
            <strong className="text-foreground">
              {siv.departmentShortName || siv.departmentName || "—"}
            </strong>{" "}
            &bull; Created{" "}
            <span className="font-mono">{formatLedgerDate(siv.createdAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCountersign ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionBusy}
              onClick={() => void openPreviewForAction("COUNTERSIGN")}
              className="h-9 rounded-md text-xs"
            >
              <CheckCircle2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              Countersign SIV
            </Button>
          ) : null}

          {canIssue ? (
            <Button
              type="button"
              size="sm"
              disabled={actionBusy}
              onClick={() => void openPreviewForAction("ISSUE")}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              Issue SIV
            </Button>
          ) : null}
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

      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                Article
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Requested
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Issued
              </th>
              <th scope="col" className="px-3 py-2.5">
                Nil Reason
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {siv.lines.map((line) => (
              <tr key={line.id}>
                <td className="px-3 py-2.5 text-foreground">
                  <span className="font-mono font-semibold">
                    {line.itemCode}
                  </span>{" "}
                  {line.itemName}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {formatTrimmedQuantity(line.requestedQty, {
                    allowZero: true,
                  })}{" "}
                  {line.unitSymbol}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                  {formatTrimmedQuantity(line.issuedQty, { allowZero: true })}{" "}
                  {line.unitSymbol}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">
                  {line.nilReason || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LedgerPostPreviewDialog
        open={previewOpen}
        title={dialogTitle}
        preview={postPreview}
        loading={previewLoading}
        busy={actionBusy}
        signerName={user?.fullName}
        signerRank={user?.rank}
        signatureImageUrl={user?.signatureImageUrl}
        confirmLabel={dialogConfirmLabel}
        onConfirm={() => void handleConfirmAction()}
        onClose={() => {
          if (actionBusy) return;
          setPreviewOpen(false);
          setPendingAction(null);
        }}
      />
    </div>
  );
}
