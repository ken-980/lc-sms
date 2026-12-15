/**
 * @file HeadApprovalInboxPage.tsx
 * @description Department Head queue for approving, posting to Stores, returning, rejecting, and recalling requisitions.
 */
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CornerUpLeft,
  Send,
  Undo2,
  XCircle,
} from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
// import { SignatureRequiredAlert } from "@/department/components/SignatureRequiredAlert";
import { SignatureRequiredAlert } from "@/departments/components/SignatureRequiredAlert";
import {
  approveAndPostHeadRequisition,
  approveHeadRequisition,
  fetchHeadRequisitions,
  fetchStaffRequisitionDetail,
  postHeadRequisitionToStore,
  recallHeadRequisition,
  rejectHeadRequisition,
  returnHeadRequisition,
  type DepartmentRequisition,
} from "../api/department.requisitions.api";
import { RequisitionSignaturesPanel } from "../components/RequisitionSignaturesPanel";

type NoteModalMode = null | "RETURN" | "REJECT" | "RECALL";

/**
 * Renders the Department Head requisition review, Approve & Post, and recall controls.
 */
export function HeadApprovalInboxPage() {
  const [queue, setQueue] = useState<DepartmentRequisition[]>([]);
  const [selected, setSelected] = useState<DepartmentRequisition | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [signatureMissingMsg, setSignatureMissingMsg] = useState<string | null>(
    null,
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modal state for Return (note), Reject (reason), Recall (note)
  const [noteModal, setNoteModal] = useState<NoteModalMode>(null);
  const [noteText, setNoteText] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const items = await fetchHeadRequisitions();
      setQueue(items);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Failed to load department approvals queue.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const selectRequisition = async (id: string) => {
    setErrorMessage(null);
    setConflictWarning(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);
    try {
      const detail = await fetchStaffRequisitionDetail(id);
      setSelected(detail);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Could not load requisition details.",
      );
    }
  };

  const handleSigningAction = async (
    action: "APPROVE_AND_POST" | "APPROVE_ONLY" | "POST_TO_STORE",
  ) => {
    if (!selected) return;
    setBusy(true);
    setErrorMessage(null);
    setConflictWarning(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);

    try {
      const updated =
        action === "APPROVE_AND_POST"
          ? await approveAndPostHeadRequisition(selected.id)
          : action === "APPROVE_ONLY"
            ? await approveHeadRequisition(selected.id)
            : await postHeadRequisitionToStore(selected.id);

      setSelected(updated);
      setSuccessMessage(
        action === "APPROVE_AND_POST"
          ? "Requisition approved, signed, and posted to Stores."
          : action === "APPROVE_ONLY"
            ? "Requisition approved and signed."
            : "Requisition posted to Stores.",
      );
      await loadQueue();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 422 && err.code === "SIGNATURE_IMAGE_REQUIRED") {
          setSignatureMissingMsg(err.message);
        } else if (err.status === 409) {
          setConflictWarning(
            err.message ||
              "This requisition was modified after the requester signed it. Return it to the requester or refresh before approving.",
          );
          await selectRequisition(selected.id);
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Action failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !noteModal) return;

    const trimmed = noteText.trim();
    if (!trimmed) {
      setNoteError(
        noteModal === "REJECT"
          ? "A rejection reason is required."
          : "A note is required.",
      );
      return;
    }

    setBusy(true);
    setNoteError(null);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated =
        noteModal === "RETURN"
          ? await returnHeadRequisition(selected.id, trimmed)
          : noteModal === "REJECT"
            ? await rejectHeadRequisition(selected.id, trimmed)
            : await recallHeadRequisition(selected.id, trimmed);

      setSelected(updated);
      setNoteModal(null);
      setNoteText("");
      setSuccessMessage(
        noteModal === "RETURN"
          ? "Requisition returned to requester."
          : noteModal === "REJECT"
            ? "Requisition rejected."
            : "Requisition recalled from Stores.",
      );
      await loadQueue();
    } catch (err: unknown) {
      setNoteError(
        err instanceof ApiError ? err.message : "Could not complete request.",
      );
    } finally {
      setBusy(false);
    }
  };

  const canApprove =
    selected?.status === "SUBMITTED" ||
    selected?.status === "PENDING_HEAD_APPROVAL";
  const canPostOnly =
    selected?.status === "APPROVED" || selected?.status === "DRAFT";
  const canRecall = selected?.status === "POSTED_TO_STORE";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="rounded-md border border-border bg-card p-5 shadow-xs">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Head Approvals &amp; Store Posting
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Review departmental requisitions, approve and post to Stores in one
          step, or return/recall requests.
        </p>
      </div>

      {signatureMissingMsg ? (
        <SignatureRequiredAlert message={signatureMissingMsg} />
      ) : null}

      {conflictWarning ? (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning/20 p-3.5 text-xs text-warning-foreground dark:text-warning"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <div>
            <p className="font-semibold">Requisition changed since signature</p>
            <p className="mt-0.5">{conflictWarning}</p>
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-success/40 bg-success/15 p-3 text-xs text-success"
        >
          {successMessage}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Queue list */}
        <section className="space-y-3 rounded-md border border-border bg-card p-4 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-semibold text-foreground">
            Department Queue ({queue.length})
          </h2>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-md" />
              <Skeleton className="h-16 w-full rounded-md" />
            </div>
          ) : queue.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
              No departmental requisitions awaiting action.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {queue.map((req) => {
                const isSelected = selected?.id === req.id;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => void selectRequisition(req.id)}
                    className={
                      isSelected
                        ? "flex w-full items-start justify-between gap-2 bg-accent/50 p-3 text-left text-xs"
                        : "flex w-full items-start justify-between gap-2 p-3 text-left text-xs hover:bg-muted/40"
                    }
                  >
                    <div>
                      <div className="font-mono font-semibold text-foreground">
                        {req.requisitionNumber ?? req.id.slice(0, 8)}
                      </div>
                      <div className="line-clamp-1 text-muted-foreground">
                        {req.purpose}
                      </div>
                      {req.requesterName ? (
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          By {req.requesterName}
                        </div>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px]">
                      {req.status}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Detail & Head actions */}
        <section className="space-y-5 rounded-md border border-border bg-card p-5 shadow-xs lg:col-span-7">
          {!selected ? (
            <div className="flex h-64 items-center justify-center rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Select a requisition from the queue to review items and sign.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {selected.requisitionNumber ?? "Requisition Review"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Requester:{" "}
                    <strong>
                      {selected.requesterName ?? "Department Staff"}
                    </strong>{" "}
                    &bull; Status:{" "}
                    <strong className="font-mono">{selected.status}</strong>
                  </p>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <span className="text-muted-foreground">Purpose:</span>
                <p className="font-medium text-foreground">
                  {selected.purpose}
                </p>
              </div>

              {/* Requested Lines (no stock/ledger quantities) */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Requested Items ({selected.lines.length})
                </h3>
                <div className="divide-y divide-border rounded-md border border-border">
                  {selected.lines.map((line, idx) => (
                    <div
                      key={`${line.itemId}-${idx}`}
                      className="flex items-center justify-between gap-3 p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-foreground">
                          {line.itemName}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {line.itemCode} &bull; {line.unitOfMeasure}
                          {line.remarks ? ` — ${line.remarks}` : ""}
                        </div>
                      </div>
                      <div className="font-mono text-sm font-semibold text-foreground">
                        {line.quantityRequested} {line.unitOfMeasure}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Attached Signatures */}
              <RequisitionSignaturesPanel signatures={selected.signatures} />

              {/* Head Workflow Controls */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                {canApprove ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setNoteText("");
                        setNoteError(null);
                        setNoteModal("RETURN");
                      }}
                      className="rounded-md text-xs"
                    >
                      <CornerUpLeft
                        aria-hidden="true"
                        className="mr-1.5 h-3.5 w-3.5"
                      />
                      Return
                    </Button>

                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setNoteText("");
                        setNoteError(null);
                        setNoteModal("REJECT");
                      }}
                      className="rounded-md text-xs"
                    >
                      <XCircle
                        aria-hidden="true"
                        className="mr-1.5 h-3.5 w-3.5"
                      />
                      Reject
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleSigningAction("APPROVE_ONLY")}
                      className="rounded-md text-xs"
                    >
                      <CheckCircle2
                        aria-hidden="true"
                        className="mr-1.5 h-3.5 w-3.5"
                      />
                      Approve only
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void handleSigningAction("APPROVE_AND_POST")
                      }
                      className="rounded-md bg-primary text-xs text-primary-foreground"
                    >
                      <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                      {busy ? "Signing..." : "Approve & Post"}
                    </Button>
                  </>
                ) : null}

                {canPostOnly ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleSigningAction("POST_TO_STORE")}
                    className="rounded-md bg-primary text-xs text-primary-foreground"
                  >
                    <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                    Post to Store
                  </Button>
                ) : null}

                {canRecall ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setNoteText("");
                      setNoteError(null);
                      setNoteModal("RECALL");
                    }}
                    className="rounded-md text-xs text-destructive"
                  >
                    <Undo2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                    Recall from Stores
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Note / Reason Modal for Return, Reject, and Recall */}
      {noteModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="head-note-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <h3
              id="head-note-modal-title"
              className="text-sm font-semibold text-foreground"
            >
              {noteModal === "RETURN" && "Return Requisition to Requester"}
              {noteModal === "REJECT" && "Reject Requisition"}
              {noteModal === "RECALL" && "Recall Requisition from Stores"}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {noteModal === "RETURN" &&
                "Explain what the requester needs to update before re-submitting."}
              {noteModal === "REJECT" &&
                "Provide a clear reason for rejecting this departmental requisition."}
              {noteModal === "RECALL" &&
                "Provide a recall note (only allowed before Stores begins processing)."}
            </p>

            <form onSubmit={handleNoteSubmit} className="mt-4 space-y-4">
              {noteError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/15 p-2.5 text-xs text-destructive"
                >
                  {noteError}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="head-action-note">
                  {noteModal === "REJECT" ? "Rejection reason *" : "Note *"}
                </Label>
                <Input
                  id="head-action-note"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Enter details..."
                  className="rounded-md"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setNoteModal(null)}
                  className="rounded-md text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy}
                  variant={noteModal === "REJECT" ? "destructive" : "default"}
                  className="rounded-md text-xs"
                >
                  {busy ? "Submitting..." : "Confirm"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
