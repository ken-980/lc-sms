/**
 * @file StoreSivDetailPage.tsx
 * @description Store Issue Voucher (SIV) processing, line-item issuance, submission, and Senior Storekeeper countersigning page.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Save,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Link, useLocation, useParams, useRouteLoaderData } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { notify } from "@/components/toast/Notify";
import { cn } from "@/lib/utils";
import { ReauthModal } from "@/requisitions/reauth/ReauthModal";
import type { StoresSessionLoaderData } from "@/stores/types/auth.types.stores";
import {
  countersignStoreSiv,
  fetchStoreSivById,
  normalizeStoreSivDetail,
  submitStoreSiv,
  updateStoreSivLine,
  type SivLineOutcome,
  type SivShortfallReason,
  type SivStatus,
  type StoreSivDetail,
  type StoreSivLineItem,
} from "../../stores/api/stores.siv.api";

interface LineDraftState {
  quantityIssued: number;
  shortfallReason: SivShortfallReason | "";
  notes: string;
  dirty: boolean;
  saving: boolean;
  error: string | null;
}

const SHORTFALL_OPTIONS: { value: SivShortfallReason; label: string }[] = [
  { value: "NOT_IN_STOCK", label: "Not in stock" },
  { value: "INSUFFICIENT_STOCK", label: "Insufficient stock" },
  { value: "CANNOT_FULFIL", label: "Cannot fulfil" },
  { value: "OTHER", label: "Other" },
];

function computeLineOutcome(requested: number, issued: number): SivLineOutcome {
  if (issued <= 0) return "NIL";
  if (issued < requested) return "ISSUED_IN_PART";
  return "ISSUED_IN_FULL";
}

function getStatusBadgeClasses(status: SivStatus): string {
  switch (status) {
    case "ISSUED_AWAITING_COLLECTION":
    case "COLLECTED":
      return "border-success/40 bg-success/15 text-success";
    case "PENDING_COUNTERSIGNATURE":
      return "border-warning/40 bg-warning/20 text-warning-foreground dark:text-warning";
    case "REJECTED_INSUFFICIENT_STOCK":
    case "CANCELLED":
      return "border-destructive/40 bg-destructive/15 text-destructive";
    case "DRAFT":
    default:
      return "border-primary/40 bg-primary/10 text-primary";
  }
}

function getOutcomeBadgeClasses(outcome: SivLineOutcome): string {
  switch (outcome) {
    case "ISSUED_IN_FULL":
      return "bg-success/15 text-success";
    case "ISSUED_IN_PART":
      return "bg-warning/20 text-warning-foreground dark:text-warning";
    case "NIL":
    default:
      return "bg-muted text-muted-foreground";
  }
}

function formatOutcomeLabel(outcome: SivLineOutcome): string {
  switch (outcome) {
    case "ISSUED_IN_FULL":
      return "Issued in Full";
    case "ISSUED_IN_PART":
      return "Issued in Part";
    case "NIL":
    default:
      return "NIL";
  }
}

function buildLineDrafts(
  items: StoreSivLineItem[],
): Record<string, LineDraftState> {
  const map: Record<string, LineDraftState> = {};
  for (const item of items) {
    map[item.id] = {
      quantityIssued: item.quantityIssued,
      shortfallReason: item.shortfallReason ?? "",
      notes: item.notes ?? "",
      dirty: false,
      saving: false,
      error: null,
    };
  }
  return map;
}

export function StoreSivDetailPage() {
  const params = useParams();
  const sivId = params.sivId ?? params.id ?? "";
  const location = useLocation();

  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const currentUser = rootData?.user;
  const userRoles = currentUser?.roles ?? [];
  const isSeniorStorekeeper = userRoles.includes("SENIOR_STORE_KEEPER");

  // Hydrate initial paint from navigation state if Start Processing passed the SIV payload
  const initialSiv = useMemo<StoreSivDetail | null>(() => {
    const state = location.state as Record<string, unknown> | null;
    if (!state) return null;
    const candidate = state.siv ?? state;
    if (
      candidate &&
      typeof candidate === "object" &&
      ("id" in candidate || "items" in candidate || "lines" in candidate)
    ) {
      const normalized = normalizeStoreSivDetail(candidate);
      return normalized.id ? normalized : null;
    }
    return null;
  }, [location.state]);

  const [siv, setSiv] = useState<StoreSivDetail | null>(initialSiv);
  const [lineDrafts, setLineDrafts] = useState<Record<string, LineDraftState>>(
    () => (initialSiv ? buildLineDrafts(initialSiv.items) : {}),
  );
  const [loading, setLoading] = useState<boolean>(!initialSiv);
  const [pageError, setPageError] = useState<string | null>(null);
  const [outcomeBanner, setOutcomeBanner] = useState<{
    tone: "success" | "warning" | "destructive";
    title: string;
    description: string;
  } | null>(null);

  const [actionBusy, setActionBusy] = useState<
    null | "SUBMIT" | "COUNTERSIGN" | "SAVE_ALL"
  >(null);
  const [pendingReauthAction, setPendingReauthAction] = useState<
    null | "SUBMIT" | "COUNTERSIGN"
  >(null);

  const applySivData = useCallback((next: StoreSivDetail) => {
    setSiv(next);
    setLineDrafts(buildLineDrafts(next.items));
  }, []);

  const loadSiv = useCallback(async () => {
    if (!sivId) {
      setPageError("Missing SIV identifier in route URL.");
      setLoading(false);
      return;
    }

    setPageError(null);
    try {
      const fresh = await fetchStoreSivById(sivId);
      applySivData(fresh);
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to load Store Issue Voucher details.",
      );
    } finally {
      setLoading(false);
    }
  }, [applySivData, sivId]);

  useEffect(() => {
    void loadSiv();
  }, [loadSiv]);

  const isDraft = siv?.status === "DRAFT";
  const hasUnsavedLines = Object.values(lineDrafts).some((d) => d.dirty);

  const canCountersign =
    Boolean(siv) &&
    siv?.status === "PENDING_COUNTERSIGNATURE" &&
    isSeniorStorekeeper &&
    (!siv.issuedById || siv.issuedById !== currentUser?.id);

  const updateDraftField = (
    line: StoreSivLineItem,
    patch: Partial<LineDraftState>,
  ) => {
    setLineDrafts((prev) => {
      const existing = prev[line.id] ?? {
        quantityIssued: line.quantityIssued,
        shortfallReason: line.shortfallReason ?? "",
        notes: line.notes ?? "",
        dirty: false,
        saving: false,
        error: null,
      };
      const merged: LineDraftState = {
        ...existing,
        ...patch,
        dirty: true,
        error: null,
      };
      // Clear shortfallReason automatically when issued equals requested
      if (merged.quantityIssued >= line.quantityRequested) {
        merged.shortfallReason = "";
      }
      return {
        ...prev,
        [line.id]: merged,
      };
    });
  };

  const persistSingleLine = async (
    line: StoreSivLineItem,
  ): Promise<boolean> => {
    const draft = lineDrafts[line.id];
    if (!draft) return true;

    const clampedQty = Math.max(
      0,
      Math.min(line.quantityRequested, Math.floor(draft.quantityIssued)),
    );
    const needsShortfall = clampedQty < line.quantityRequested;

    if (needsShortfall && !draft.shortfallReason) {
      setLineDrafts((prev) => ({
        ...prev,
        [line.id]: {
          ...draft,
          error:
            "Select a shortfall reason whenever issued quantity is less than requested.",
        },
      }));
      return false;
    }

    setLineDrafts((prev) => ({
      ...prev,
      [line.id]: { ...draft, saving: true, error: null },
    }));

    try {
      const updated = await updateStoreSivLine(line.id, {
        quantityIssued: clampedQty,
        shortfallReason: needsShortfall
          ? (draft.shortfallReason as SivShortfallReason)
          : null,
        notes: draft.notes,
      });

      if ("items" in updated && Array.isArray(updated.items)) {
        applySivData(updated);
      } else {
        const updatedLine = updated as StoreSivLineItem;
        setSiv((prev: StoreSivDetail | null) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((it: StoreSivLineItem) =>
                  it.id === line.id
                    ? {
                        ...it,
                        quantityIssued:
                          updatedLine.quantityIssued ?? clampedQty,
                        lineOutcome: computeLineOutcome(
                          it.quantityRequested,
                          updatedLine.quantityIssued ?? clampedQty,
                        ),
                        shortfallReason: needsShortfall
                          ? (draft.shortfallReason as SivShortfallReason)
                          : null,
                        notes: draft.notes.trim() || null,
                      }
                    : it,
                ),
              }
            : prev,
        );
        setLineDrafts((prev) => ({
          ...prev,
          [line.id]: {
            ...draft,
            quantityIssued: clampedQty,
            dirty: false,
            saving: false,
            error: null,
          },
        }));
      }

      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to save line item.";
      setLineDrafts((prev) => ({
        ...prev,
        [line.id]: { ...draft, saving: false, error: msg },
      }));
      return false;
    }
  };

  const saveAllDirtyLines = async (): Promise<boolean> => {
    if (!siv) return false;
    const dirtyLines = siv.items.filter(
      (line: StoreSivLineItem) => lineDrafts[line.id]?.dirty,
    );
    if (dirtyLines.length === 0) return true;

    setActionBusy("SAVE_ALL");
    try {
      for (const line of dirtyLines) {
        const ok = await persistSingleLine(line);
        if (!ok) {
          notify.warning({
            title: "Line Validation Required",
            description: `Check line #${line.lineNo} (${line.itemName}) before continuing.`,
          });
          return false;
        }
      }
      notify.success({
        title: "Lines Saved",
        description: "All SIV line-item decisions have been saved.",
      });
      return true;
    } finally {
      setActionBusy(null);
    }
  };

  const announceOutcome = (
    updated: StoreSivDetail,
    action: "SUBMIT" | "COUNTERSIGN",
  ) => {
    if (updated.status === "ISSUED_AWAITING_COLLECTION") {
      const desc = updated.sivNumber
        ? `SIV ${updated.sivNumber} has been issued and is awaiting department collection.`
        : "The SIV has been issued and is awaiting department collection.";
      setOutcomeBanner({
        tone: "success",
        title:
          action === "COUNTERSIGN"
            ? "Countersigned & Issued"
            : "SIV Issued — Awaiting Collection",
        description: desc,
      });
      notify.success({ title: "SIV Issued", description: desc });
    } else if (updated.status === "PENDING_COUNTERSIGNATURE") {
      const desc =
        "SIV submitted and routed to a Senior Storekeeper for countersignature.";
      setOutcomeBanner({
        tone: "warning",
        title: "Sent for Countersignature",
        description: desc,
      });
      notify.info({ title: "Pending Countersignature", description: desc });
    } else if (updated.status === "REJECTED_INSUFFICIENT_STOCK") {
      const desc =
        "All requested lines were marked NIL (zero stock). Requisition closed as rejected for insufficient stock.";
      setOutcomeBanner({
        tone: "destructive",
        title: "Rejected — Insufficient Stock",
        description: desc,
      });
      notify.warning({ title: "Insufficient Stock", description: desc });
    }
  };

  const runSubmitSiv = async () => {
    if (!siv) return;
    setPageError(null);

    if (hasUnsavedLines) {
      const saved = await saveAllDirtyLines();
      if (!saved) return;
    }

    // Validate all lines have shortfallReason if quantityIssued < quantityRequested
    for (const line of siv.items) {
      const draft = lineDrafts[line.id];
      const qty = draft ? draft.quantityIssued : line.quantityIssued;
      const reason = draft ? draft.shortfallReason : line.shortfallReason;
      if (qty < line.quantityRequested && !reason) {
        setLineDrafts((prev) => ({
          ...prev,
          [line.id]: {
            ...(prev[line.id] ?? {
              quantityIssued: qty,
              shortfallReason: "",
              notes: line.notes ?? "",
              dirty: false,
              saving: false,
              error: null,
            }),
            error:
              "Shortfall reason is required when issuing less than requested.",
          },
        }));
        notify.warning({
          title: "Missing Shortfall Reason",
          description: `Provide a shortfall reason on line #${line.lineNo} (${line.itemName}).`,
        });
        return;
      }
    }

    setActionBusy("SUBMIT");
    try {
      const updated = await submitStoreSiv(siv.id);
      applySivData(updated);
      announceOutcome(updated, "SUBMIT");
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        err.code === "REAUTH_REQUIRED"
      ) {
        setPendingReauthAction("SUBMIT");
        return;
      }
      const msg =
        err instanceof ApiError ? err.message : "Failed to submit SIV.";
      setPageError(msg);
      notify.error({ title: "Submit Failed", description: msg });
    } finally {
      setActionBusy(null);
    }
  };

  const runCountersignSiv = async () => {
    if (!siv) return;
    setPageError(null);
    setActionBusy("COUNTERSIGN");
    try {
      const updated = await countersignStoreSiv(siv.id);
      applySivData(updated);
      announceOutcome(updated, "COUNTERSIGN");
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        err.code === "REAUTH_REQUIRED"
      ) {
        setPendingReauthAction("COUNTERSIGN");
        return;
      }
      const msg =
        err instanceof ApiError ? err.message : "Failed to countersign SIV.";
      setPageError(msg);
      notify.error({ title: "Countersign Failed", description: msg });
    } finally {
      setActionBusy(null);
    }
  };

  const handleReauthSuccess = async () => {
    const actionToRetry = pendingReauthAction;
    setPendingReauthAction(null);

    if (actionToRetry === "SUBMIT") {
      await runSubmitSiv();
    } else if (actionToRetry === "COUNTERSIGN") {
      await runCountersignSiv();
    }
  };

  if (loading && !siv) {
    return (
      <div aria-busy="true" className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-36 w-full rounded-md" />
        <Skeleton className="h-80 w-full rounded-md" />
      </div>
    );
  }

  if (pageError && !siv) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Link
          to="/storekeeper/requisitions/verification"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Verification Queue
        </Link>
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
        >
          {pageError}
        </div>
      </div>
    );
  }

  if (!siv) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/storekeeper/requisitions/verification"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Verification Queue
        </Link>

        <Link
          to="/storekeeper/requisitions/issues"
          className="text-xs font-medium text-primary hover:underline"
        >
          View All Station SIVs
        </Link>
      </div>

      {/* SIV Header Card */}
      <section className="rounded-md border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {siv.sivNumber
                  ? `Store Issue Voucher • ${siv.sivNumber}`
                  : "Draft Store Issue Voucher (SIV)"}
              </h1>
              <span
                className={cn(
                  "rounded-md border px-2.5 py-0.5 text-xs font-semibold",
                  getStatusBadgeClasses(siv.status),
                )}
              >
                {siv.status.replace(/_/g, " ")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Verify stock availability per ledger folio, record issued
              quantities, and submit for issuance.
            </p>
          </div>

          {/* Role Routing Indicator */}
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>
                {isSeniorStorekeeper ? "Senior Storekeeper" : "Storekeeper"}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isSeniorStorekeeper
                ? "Submitting issues this SIV directly on your signature."
                : "Submitting routes to a Senior Storekeeper for countersignature (unless all lines are NIL)."}
            </p>
          </div>
        </div>

        {/* Metadata Grid */}
        <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">SIV Number</dt>
            <dd className="mt-0.5 font-mono font-semibold text-foreground">
              {siv.sivNumber ?? "Pending allocation on issue"}
            </dd>
          </div>

          <div>
            <dt className="text-muted-foreground">Linked Requisition</dt>
            <dd className="mt-0.5 font-mono font-semibold">
              {siv.requisitionId ? (
                <Link
                  to={`/storekeeper/requisitions/${encodeURIComponent(siv.requisitionId)}`}
                  className="text-primary underline hover:opacity-80"
                >
                  {siv.requisitionNumber ?? siv.requisitionId}
                </Link>
              ) : (
                <span>{siv.requisitionNumber ?? "—"}</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-muted-foreground">Issuing Station</dt>
            <dd className="mt-0.5 font-medium text-foreground">
              {siv.stationName ?? "—"}
            </dd>
          </div>

          <div>
            <dt className="text-muted-foreground">Issue / Created Date</dt>
            <dd className="mt-0.5 font-mono text-foreground">
              {siv.issueDate ?? siv.createdAt ?? "—"}
            </dd>
          </div>

          {siv.departmentName ? (
            <div>
              <dt className="text-muted-foreground">Requesting Department</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {siv.departmentName}
              </dd>
            </div>
          ) : null}

          {siv.issuedByName ? (
            <div>
              <dt className="text-muted-foreground">Prepared / Issued By</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {siv.issuedByName}
              </dd>
            </div>
          ) : null}

          {siv.countersignedByName ? (
            <div>
              <dt className="text-muted-foreground">Countersigned By</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {siv.countersignedByName}
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      {/* Banners */}
      {pageError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {pageError}
        </div>
      ) : null}

      {outcomeBanner ? (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-start gap-2.5 rounded-md border p-3.5 text-xs",
            outcomeBanner.tone === "success"
              ? "border-success/40 bg-success/15 text-success"
              : outcomeBanner.tone === "warning"
                ? "border-warning/40 bg-warning/20 text-warning-foreground dark:text-warning"
                : "border-destructive/40 bg-destructive/15 text-destructive",
          )}
        >
          {outcomeBanner.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className="font-semibold">{outcomeBanner.title}</p>
            <p className="mt-0.5">{outcomeBanner.description}</p>
          </div>
        </div>
      ) : null}

      {/* SIV Line Items Section */}
      <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Voucher Line Items ({siv.items.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              {isDraft
                ? "Enter quantities to issue (0 to requested). A shortfall reason is required whenever issued quantity is less than requested."
                : "Line-item quantities are locked because this SIV is no longer in DRAFT status."}
            </p>
          </div>

          {isDraft && hasUnsavedLines ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionBusy !== null}
              onClick={() => void saveAllDirtyLines()}
              className="rounded-md text-xs"
            >
              {actionBusy === "SAVE_ALL" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Save All Changes
            </Button>
          ) : null}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto rounded-md border border-border lg:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 font-medium text-muted-foreground uppercase">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Item</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Ledger Folio</th>
                <th className="p-3 text-right">Requested</th>
                <th className="w-28 p-3 text-right">Issued</th>
                <th className="p-3">Outcome</th>
                <th className="w-48 p-3">Shortfall Reason</th>
                <th className="w-48 p-3">Notes</th>
                {isDraft ? <th className="p-3 text-right">Line</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {siv.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={isDraft ? 10 : 9}
                    className="p-6 text-center text-muted-foreground"
                  >
                    No line items found on this Store Issue Voucher.
                  </td>
                </tr>
              ) : (
                siv.items.map((line: StoreSivLineItem) => {
                  const draft = lineDrafts[line.id];
                  const issuedQty = draft
                    ? draft.quantityIssued
                    : line.quantityIssued;
                  const shortfallVal = draft
                    ? draft.shortfallReason
                    : (line.shortfallReason ?? "");
                  const notesVal = draft ? draft.notes : (line.notes ?? "");
                  const outcome = computeLineOutcome(
                    line.quantityRequested,
                    issuedQty,
                  );
                  const needsShortfall = issuedQty < line.quantityRequested;

                  return (
                    <tr key={line.id} className="align-top">
                      <td className="p-3 font-mono text-muted-foreground">
                        {line.lineNo}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-foreground">
                          {line.itemName}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {line.itemCode}
                        </div>
                        {draft?.error ? (
                          <p
                            role="alert"
                            className="mt-1 text-[11px] text-destructive"
                          >
                            {draft.error}
                          </p>
                        ) : null}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {line.unitOfMeasure}
                      </td>
                      <td className="p-3 font-mono">
                        {line.folioNumberPrint ? (
                          <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                            {line.folioNumberPrint}
                          </span>
                        ) : (
                          <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            NIL
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono font-medium">
                        {line.quantityRequested}
                      </td>
                      <td className="p-3 text-right">
                        {isDraft ? (
                          <Input
                            type="number"
                            min={0}
                            max={line.quantityRequested}
                            value={issuedQty}
                            disabled={draft?.saving || actionBusy !== null}
                            onChange={(e) => {
                              const rawNum = Number(e.target.value);
                              const nextQty = Number.isNaN(rawNum)
                                ? 0
                                : Math.max(
                                    0,
                                    Math.min(
                                      line.quantityRequested,
                                      Math.floor(rawNum),
                                    ),
                                  );
                              updateDraftField(line, {
                                quantityIssued: nextQty,
                              });
                            }}
                            className="h-8 rounded-md text-right font-mono"
                          />
                        ) : (
                          <span className="font-mono font-semibold">
                            {line.quantityIssued}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={cn(
                            "inline-block rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                            getOutcomeBadgeClasses(outcome),
                          )}
                        >
                          {formatOutcomeLabel(outcome)}
                        </span>
                      </td>
                      <td className="p-3">
                        {isDraft ? (
                          <select
                            aria-label={`Shortfall reason for ${line.itemName}`}
                            value={shortfallVal}
                            disabled={
                              !needsShortfall ||
                              draft?.saving ||
                              actionBusy !== null
                            }
                            onChange={(e) =>
                              updateDraftField(line, {
                                shortfallReason: e.target.value as
                                  | SivShortfallReason
                                  | "",
                              })
                            }
                            className={cn(
                              "h-8 w-full rounded-md border border-input bg-background px-2 text-xs",
                              !needsShortfall && "opacity-50",
                            )}
                          >
                            <option value="">
                              {needsShortfall ? "Select reason..." : "None"}
                            </option>
                            {SHORTFALL_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-muted-foreground">
                            {line.shortfallReason
                              ? line.shortfallReason.replace(/_/g, " ")
                              : "—"}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {isDraft ? (
                          <Input
                            placeholder="Optional note..."
                            value={notesVal}
                            disabled={draft?.saving || actionBusy !== null}
                            onChange={(e) =>
                              updateDraftField(line, { notes: e.target.value })
                            }
                            className="h-8 rounded-md text-xs"
                          />
                        ) : (
                          <span className="text-muted-foreground">
                            {line.notes ?? "—"}
                          </span>
                        )}
                      </td>
                      {isDraft ? (
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            variant={draft?.dirty ? "default" : "outline"}
                            size="sm"
                            disabled={
                              !draft?.dirty ||
                              draft?.saving ||
                              actionBusy !== null
                            }
                            onClick={() => void persistSingleLine(line)}
                            className="h-8 rounded-md px-2.5 text-xs"
                          >
                            {draft?.saving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : draft?.dirty ? (
                              "Save"
                            ) : (
                              <Check className="h-3.5 w-3.5 text-success" />
                            )}
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile / Tablet Line Cards */}
        <div className="space-y-3 lg:hidden">
          {siv.items.map((line: StoreSivLineItem) => {
            const draft = lineDrafts[line.id];
            const issuedQty = draft
              ? draft.quantityIssued
              : line.quantityIssued;
            const shortfallVal = draft
              ? draft.shortfallReason
              : (line.shortfallReason ?? "");
            const notesVal = draft ? draft.notes : (line.notes ?? "");
            const outcome = computeLineOutcome(
              line.quantityRequested,
              issuedQty,
            );
            const needsShortfall = issuedQty < line.quantityRequested;

            return (
              <div
                key={line.id}
                className="space-y-3 rounded-md border border-border bg-background p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      #{line.lineNo} {line.itemName}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {line.itemCode} &bull; {line.unitOfMeasure} &bull; Folio:{" "}
                      {line.folioNumberPrint ?? "NIL"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[11px] font-medium",
                      getOutcomeBadgeClasses(outcome),
                    )}
                  >
                    {formatOutcomeLabel(outcome)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-muted-foreground">Requested</span>
                    <p className="mt-1 font-mono font-semibold">
                      {line.quantityRequested}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Issued</span>
                    {isDraft ? (
                      <Input
                        type="number"
                        min={0}
                        max={line.quantityRequested}
                        value={issuedQty}
                        disabled={draft?.saving || actionBusy !== null}
                        onChange={(e) => {
                          const rawNum = Number(e.target.value);
                          const nextQty = Number.isNaN(rawNum)
                            ? 0
                            : Math.max(
                                0,
                                Math.min(
                                  line.quantityRequested,
                                  Math.floor(rawNum),
                                ),
                              );
                          updateDraftField(line, { quantityIssued: nextQty });
                        }}
                        className="mt-1 h-8 rounded-md font-mono"
                      />
                    ) : (
                      <p className="mt-1 font-mono font-semibold">
                        {line.quantityIssued}
                      </p>
                    )}
                  </div>
                </div>

                {isDraft ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="text-muted-foreground">
                        Shortfall Reason
                      </span>
                      <select
                        value={shortfallVal}
                        disabled={
                          !needsShortfall ||
                          draft?.saving ||
                          actionBusy !== null
                        }
                        onChange={(e) =>
                          updateDraftField(line, {
                            shortfallReason: e.target.value as
                              | SivShortfallReason
                              | "",
                          })
                        }
                        className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">
                          {needsShortfall ? "Select reason..." : "None"}
                        </option>
                        {SHORTFALL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Notes</span>
                      <Input
                        placeholder="Optional note..."
                        value={notesVal}
                        disabled={draft?.saving || actionBusy !== null}
                        onChange={(e) =>
                          updateDraftField(line, { notes: e.target.value })
                        }
                        className="mt-1 h-8 rounded-md text-xs"
                      />
                    </div>
                  </div>
                ) : null}

                {draft?.error ? (
                  <p role="alert" className="text-xs text-destructive">
                    {draft.error}
                  </p>
                ) : null}

                {isDraft && draft?.dirty ? (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={draft.saving || actionBusy !== null}
                      onClick={() => void persistSingleLine(line)}
                      className="h-8 rounded-md text-xs"
                    >
                      {draft.saving ? "Saving..." : "Save Line"}
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Footer Actions: Submit (DRAFT) or Countersign & Issue (PENDING_COUNTERSIGNATURE) */}
        {isDraft || canCountersign ? (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {isDraft ? (
              <Button
                type="button"
                disabled={actionBusy !== null || siv.items.length === 0}
                onClick={() => void runSubmitSiv()}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {actionBusy === "SUBMIT" ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-4 w-4" />
                )}
                {isSeniorStorekeeper
                  ? "Sign & Issue SIV"
                  : "Submit SIV for Countersignature"}
              </Button>
            ) : null}

            {canCountersign ? (
              <Button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void runCountersignSiv()}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {actionBusy === "COUNTERSIGN" ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <FileCheck2 className="mr-1.5 h-4 w-4" />
                )}
                Countersign &amp; Issue SIV
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Step-up Re-authentication Modal on 401 REAUTH_REQUIRED */}
      <ReauthModal
        isOpen={pendingReauthAction !== null}
        onClose={() => setPendingReauthAction(null)}
        onSuccess={handleReauthSuccess}
        title="Re-authenticate to Submit or Countersign SIV"
      />
    </div>
  );
}
