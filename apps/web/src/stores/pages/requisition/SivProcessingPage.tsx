/**
 * @file SivProcessingPage.tsx
 * @description Storekeeper & Senior Storekeeper SIV line-item decision, folio check,
 * signed submission, and countersignature issuance screen.
 */
import React, { useEffect, useState } from "react";
import { useLoaderData, useFetcher, Link } from "react-router";
import {
  ArrowLeft,
  Save,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  Package,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ReauthModal } from "@/requisitions/reauth/ReauthModal";
import { useSignedAction } from "@/hooks/useSignedAction";
import { notify } from "@/components/toast/Notify";

type ShortfallReason =
  | "NOT_IN_STOCK"
  | "INSUFFICIENT_STOCK"
  | "CANNOT_FULFIL"
  | "OTHER"
  | "";

interface LineDraftState {
  quantityIssued: string;
  shortfallReason: ShortfallReason;
  notes: string;
  dirty: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  PENDING_COUNTERSIGNATURE: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  ISSUED_AWAITING_COLLECTION:
    "bg-indigo-500/10 text-indigo-700 border-indigo-500/30",
  COLLECTED: "bg-emerald-600/15 text-emerald-800 border-emerald-600/30",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/30",
};

interface SivProcessingPageProps {
  currentUserId: string;
  isSeniorStorekeeper: boolean;
}

export const SivProcessingPage: React.FC<SivProcessingPageProps> = ({
  currentUserId,
  isSeniorStorekeeper,
}) => {
  const { siv } = useLoaderData() as { siv: any };

  const lineFetcher = useFetcher<{
    ok: boolean;
    intent?: string;
    error?: string;
  }>({
    key: "siv-line-update",
  });

  const {
    fetcher: signedFetcher,
    submitSigned,
    isSubmitting: isSignedSubmitting,
    reauthModalProps,
  } = useSignedAction("siv-signed-action");

  // Local editable state per SIV line item
  const [lineStates, setLineStates] = useState<Record<string, LineDraftState>>(
    {},
  );

  // Sync local line state whenever loader refreshes SIV items
  useEffect(() => {
    const initial: Record<string, LineDraftState> = {};
    for (const item of siv.items ?? []) {
      initial[item.id] = {
        quantityIssued: String(Number(item.quantityIssued)),
        shortfallReason: (item.shortfallReason as ShortfallReason) ?? "",
        notes: item.notes ?? "",
        dirty: false,
      };
    }
    setLineStates(initial);
  }, [siv]);

  // Toast feedback for line saves
  useEffect(() => {
    if (lineFetcher.state === "idle" && lineFetcher.data) {
      if (lineFetcher.data.ok) {
        notify.success({
          title: "Line Updated",
          description: "SIV line decision and folio mapping saved.",
        });
      } else {
        notify.error({
          title: "Invalid Line Decision",
          description: lineFetcher.data.error ?? "Unable to save line item.",
        });
      }
    }
  }, [lineFetcher.state, lineFetcher.data]);

  // Toast feedback for signed SIV submission or countersignature
  useEffect(() => {
    if (signedFetcher.state === "idle" && signedFetcher.data) {
      if (signedFetcher.data.ok) {
        const resultAction = (signedFetcher.data.result as any)?.actionTaken;
        const msg =
          signedFetcher.data.intent === "countersign-siv"
            ? "SIV countersigned, issued, and stock ledger deducted."
            : resultAction === "PENDING_COUNTERSIGNATURE"
              ? "SIV signed and routed to Senior Storekeeper for countersignature."
              : resultAction === "REJECTED_NO_STOCK"
                ? "All items marked Nil; requisition closed for insufficient stock."
                : "SIV signed, issued, and stock ledger deducted.";

        notify.success({ title: "SIV Processed", description: msg });
      } else if (signedFetcher.data.code !== "REAUTH_REQUIRED") {
        notify.error({
          title: "Issuance Failed",
          description:
            signedFetcher.data.error ?? "Unable to complete SIV signature.",
        });
      }
    }
  }, [signedFetcher.state, signedFetcher.data]);

  const updateField = (
    sivItemId: string,
    field: keyof Omit<LineDraftState, "dirty">,
    value: string,
  ) => {
    setLineStates((prev) => {
      const current = prev[sivItemId];
      if (!current) return prev;
      return {
        ...prev,
        [sivItemId]: {
          ...current,
          [field]: value,
          dirty: true,
        },
      };
    });
  };

  const handleSaveLine = (line: any) => {
    const draft = lineStates[line.id];
    if (!draft) return;

    const qty = Number(draft.quantityIssued);
    const requested = Number(line.quantityRequested);

    if (Number.isNaN(qty) || qty < 0 || qty > requested) {
      notify.error({
        title: "Invalid Quantity",
        description: `Issued quantity must be between 0 and ${requested}.`,
      });
      return;
    }

    if (qty < requested && !draft.shortfallReason) {
      notify.error({
        title: "Shortfall Reason Required",
        description:
          "Select a shortfall reason whenever issuing less than requested.",
      });
      return;
    }

    lineFetcher.submit(
      {
        intent: "update-line",
        sivItemId: line.id,
        quantityIssued: qty,
        shortfallReason: qty < requested ? draft.shortfallReason : undefined,
        notes: draft.notes.trim() || undefined,
      } as any,
      { method: "POST", encType: "application/json" },
    );
  };

  const isDraft = siv.status === "DRAFT";
  const isIssuer = siv.issuedById === currentUserId;
  const canEditLines = isDraft && isIssuer;
  const hasUnsavedLines = Object.values(lineStates).some((l) => l.dirty);
  const canSubmitSiv = isDraft && isIssuer && !hasUnsavedLines;
  const canCountersign =
    siv.status === "PENDING_COUNTERSIGNATURE" &&
    isSeniorStorekeeper &&
    !isIssuer;

  const isBusy = lineFetcher.state !== "idle" || isSignedSubmitting;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Navigation & Header */}
      <div className="flex items-center justify-between">
        <Link
          to="/storekeeper/requisitions/issues"
          className="inline-flex items-center text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          Back to Store Issue Vouchers
        </Link>
      </div>

      <div className="bg-card border border-border rounded-md p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {siv.sivNumber ?? "Draft Store Issue Voucher"}
            </h1>
            <span
              className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                STATUS_STYLES[siv.status] ??
                "bg-muted text-foreground border-border"
              }`}
            >
              {siv.status.replaceAll("_", " ")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Requisition{" "}
            <span className="font-mono font-medium text-foreground">
              {siv.requisition?.requisitionNumber}
            </span>{" "}
            • {siv.requisition?.department?.name} ({siv.station?.code}) •
            Requested by{" "}
            <span className="font-medium text-foreground">
              {siv.requisition?.requestedBy?.fullName}
            </span>
          </p>
        </div>

        {/* Primary Signing / Issuance Actions */}
        <div className="flex items-center gap-3">
          {canSubmitSiv && (
            <Button
              disabled={isBusy}
              onClick={() => submitSigned({ intent: "submit-siv" })}
              className="rounded-md bg-primary text-primary-foreground"
            >
              <ShieldCheck className="h-4 w-4 mr-1.5" />
              {siv.requiresCountersignature
                ? "Sign & Send for Countersignature"
                : "Sign & Issue SIV"}
            </Button>
          )}

          {isDraft && isIssuer && hasUnsavedLines && (
            <span className="text-xs text-amber-600 flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5" />
              Save modified lines before signing
            </span>
          )}

          {canCountersign && (
            <Button
              disabled={isBusy}
              onClick={() => submitSigned({ intent: "countersign-siv" })}
              className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              Countersign & Deduct Ledger
            </Button>
          )}
        </div>
      </div>

      {/* Requisition Context Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Requisition Purpose
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {siv.requisition?.purpose}
          </p>
        </div>
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Prepared By (Storekeeper)
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {siv.issuedBy?.fullName}
            {siv.issuedBy?.rank ? ` (${siv.issuedBy.rank})` : ""}
          </p>
        </div>
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Countersignature Requirement
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {siv.requiresCountersignature
              ? siv.countersignedBy
                ? `Countersigned by ${siv.countersignedBy.fullName}`
                : "Required (Senior Storekeeper)"
              : "Not required (Senior Storekeeper issue)"}
          </p>
        </div>
      </div>

      {/* SIV Line-Item Decision Table */}
      <div className="bg-card border border-border rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              SIV Line Items & Folio Balances
            </h2>
          </div>
          {canEditLines && (
            <span className="text-xs text-muted-foreground">
              Adjust quantities against live station folio balances and click
              Save per row
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">#</th>
                <th className="text-left px-4 py-2.5">Item</th>
                <th className="text-left px-4 py-2.5">Folio</th>
                <th className="text-right px-4 py-2.5">Stock Bal.</th>
                <th className="text-right px-4 py-2.5">Req. Qty</th>
                <th className="text-right px-4 py-2.5">Issue Qty</th>
                <th className="text-left px-4 py-2.5">Shortfall Reason</th>
                <th className="text-left px-4 py-2.5">Remarks</th>
                {canEditLines && (
                  <th className="text-right px-4 py-2.5">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {siv.items?.map((line: any) => {
                const stationFolio =
                  line.folio ?? line.item?.folios?.[0] ?? null;
                const availableBalance = stationFolio
                  ? Number(stationFolio.balance)
                  : 0;
                const requested = Number(line.quantityRequested);
                const draft = lineStates[line.id] ?? {
                  quantityIssued: String(Number(line.quantityIssued)),
                  shortfallReason:
                    (line.shortfallReason as ShortfallReason) ?? "",
                  notes: line.notes ?? "",
                  dirty: false,
                };
                const issuedNum = Number(draft.quantityIssued);
                const isShortfall =
                  !Number.isNaN(issuedNum) && issuedNum < requested;
                const exceedsStock =
                  !Number.isNaN(issuedNum) && issuedNum > availableBalance;

                return (
                  <tr
                    key={line.id}
                    className={draft.dirty ? "bg-amber-500/5" : ""}
                  >
                    <td className="px-4 py-3 text-muted-foreground">
                      {line.lineNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {line.item?.name}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {line.item?.code} ({line.unitOfMeasure?.code})
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {stationFolio?.folioNumber ?? (
                        <span className="text-destructive">No Folio</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium">
                      <span
                        className={
                          availableBalance < requested
                            ? "text-amber-600"
                            : "text-emerald-600"
                        }
                      >
                        {availableBalance}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {requested}
                    </td>
                    <td className="px-4 py-3 text-right w-28">
                      {canEditLines ? (
                        <div>
                          <Input
                            type="number"
                            min={0}
                            max={requested}
                            step="any"
                            value={draft.quantityIssued}
                            onChange={(e) =>
                              updateField(
                                line.id,
                                "quantityIssued",
                                e.target.value,
                              )
                            }
                            className={`h-8 text-right rounded-md ${
                              exceedsStock ? "border-destructive" : ""
                            }`}
                          />
                          {exceedsStock && (
                            <span className="text-[10px] text-destructive block mt-0.5">
                              Exceeds stock
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="font-semibold">
                          {Number(line.quantityIssued)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 w-48">
                      {canEditLines ? (
                        <select
                          disabled={!isShortfall}
                          value={isShortfall ? draft.shortfallReason : ""}
                          onChange={(e) =>
                            updateField(
                              line.id,
                              "shortfallReason",
                              e.target.value,
                            )
                          }
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                        >
                          <option value="">
                            {isShortfall ? "Select reason..." : "Full issue"}
                          </option>
                          <option value="INSUFFICIENT_STOCK">
                            Insufficient Stock
                          </option>
                          <option value="NOT_IN_STOCK">Not in Stock</option>
                          <option value="CANNOT_FULFIL">Cannot Fulfil</option>
                          <option value="OTHER">Other</option>
                        </select>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {line.shortfallReason
                            ? line.shortfallReason.replaceAll("_", " ")
                            : "—"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 w-48">
                      {canEditLines ? (
                        <Input
                          type="text"
                          placeholder="Optional note..."
                          value={draft.notes}
                          onChange={(e) =>
                            updateField(line.id, "notes", e.target.value)
                          }
                          className="h-8 text-xs rounded-md"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {line.notes || "—"}
                        </span>
                      )}
                    </td>
                    {canEditLines && (
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={draft.dirty ? "default" : "outline"}
                          disabled={isBusy || !draft.dirty}
                          onClick={() => handleSaveLine(line)}
                          className="h-8 rounded-md"
                        >
                          <Save className="h-3.5 w-3.5 mr-1" />
                          Save
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recorded Signatures */}
      <div className="bg-card border border-border rounded-md p-4 space-y-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">
            SIV Signatures
          </h2>
        </div>
        {siv.signatures?.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No signatures recorded yet. Sign once all line decisions are saved.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {siv.signatures?.map((sig: any) => (
              <div
                key={sig.id}
                className="p-3 rounded-md border border-border bg-background text-xs"
              >
                <div className="font-semibold text-foreground">
                  {sig.capacity.replaceAll("_", " ")}
                </div>
                <div className="text-muted-foreground mt-0.5">
                  {sig.signerNameSnapshot}
                  {sig.signerRankSnapshot ? ` — ${sig.signerRankSnapshot}` : ""}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Signed: {new Date(sig.signedAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mandatory Re-Authentication Modal */}
      <ReauthModal {...reauthModalProps} />
    </div>
  );
};
