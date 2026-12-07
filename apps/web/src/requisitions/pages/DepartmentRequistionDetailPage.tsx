/**
 * @file DepartmentRequisitionDetailPage.tsx
 * @description Department Head & Staff detail view for reviewing requisitions,
 * executing signed approvals, returning/rejecting with mandatory notes,
 * posting to Stores, recalling before Stores processing, and confirming collection.
 */
import React, { useEffect, useState } from "react";
import { useLoaderData, useFetcher } from "react-router";
import {
  CheckCircle2,
  CornerUpLeft,
  XCircle,
  Send,
  RotateCcw,
  ShieldCheck,
  Clock,
  FileText,
  PackageCheck,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReauthModal } from "../reauth/ReauthModal";
import { useSignedAction } from "@/hooks/useSignedAction";
import { notify } from "@/components/toast/Notify";

type NoteModalIntent =
  | "return"
  | "reject"
  | "recall"
  | "confirm-on-behalf"
  | "report-problem"
  | null;

const NOTE_MODAL_CONFIG: Record<
  Exclude<NoteModalIntent, null>,
  {
    title: string;
    description: string;
    submitLabel: string;
    variant: "default" | "destructive";
  }
> = {
  return: {
    title: "Return Requisition for Correction",
    description:
      "Provide clear instructions so the requester can revise and resubmit.",
    submitLabel: "Return to Requester",
    variant: "default",
  },
  reject: {
    title: "Reject Requisition",
    description:
      "This permanently closes the requisition. Provide a formal reason.",
    submitLabel: "Confirm Rejection",
    variant: "destructive",
  },
  recall: {
    title: "Recall Posted Requisition",
    description:
      "Pull this requisition back from the Stores queue (only allowed before Stores begins processing).",
    submitLabel: "Recall Requisition",
    variant: "default",
  },
  "confirm-on-behalf": {
    title: "Confirm Collection on Behalf",
    description:
      "Record receipt on behalf of an unavailable requester. An explanation is required for audit.",
    submitLabel: "Confirm Collection",
    variant: "default",
  },
  "report-problem": {
    title: "Report Receipt Discrepancy",
    description:
      "Describe the quantity mismatch or item issue for the Storekeeper.",
    submitLabel: "Submit Problem Report",
    variant: "destructive",
  },
};

const STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground border-border",
  PENDING_DEPARTMENTAL_APPROVAL:
    "bg-amber-500/10 text-amber-700 border-amber-500/30",
  RETURNED_FOR_CORRECTION:
    "bg-orange-500/10 text-orange-700 border-orange-500/30",
  APPROVED_BY_DEPARTMENT_HEAD:
    "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
  REJECTED_BY_DEPARTMENT_HEAD:
    "bg-destructive/10 text-destructive border-destructive/30",
  PENDING_STORES_VERIFICATION:
    "bg-blue-500/10 text-blue-700 border-blue-500/30",
  ISSUED_AWAITING_COLLECTION:
    "bg-indigo-500/10 text-indigo-700 border-indigo-500/30",
  COLLECTED: "bg-emerald-600/15 text-emerald-800 border-emerald-600/30",
  REJECTED_INSUFFICIENT_STOCK:
    "bg-destructive/10 text-destructive border-destructive/30",
};

interface DepartmentRequisitionDetailPageProps {
  currentUserId: string;
  isDepartmentHead: boolean;
}

export const DepartmentRequisitionDetailPage: React.FC<
  DepartmentRequisitionDetailPageProps
> = ({ currentUserId, isDepartmentHead }) => {
  const { requisition } = useLoaderData() as { requisition: any };

  // Signed fetcher (handles ReauthModal automatically on REAUTH_REQUIRED)
  const {
    fetcher: signedFetcher,
    submitSigned,
    isSubmitting: isSignedSubmitting,
    reauthModalProps,
  } = useSignedAction("req-signed-action");

  // Unsigned fetcher (handles return, reject, post-to-store, recall, confirm-on-behalf, report-problem)
  const actionFetcher = useFetcher<{
    ok: boolean;
    intent?: string;
    error?: string;
  }>({
    key: "req-standard-action",
  });

  const [noteModalIntent, setNoteModalIntent] = useState<NoteModalIntent>(null);
  const [noteText, setNoteText] = useState("");

  // Toast feedback for signed actions
  useEffect(() => {
    if (signedFetcher.state === "idle" && signedFetcher.data) {
      if (signedFetcher.data.ok) {
        const labels: Record<string, string> = {
          submit: "Requisition signed and submitted for approval.",
          approve: "Requisition signed and approved.",
          "confirm-collection": "Collection receipt signed and confirmed.",
        };
        notify.success({
          title: "Success",
          description:
            labels[signedFetcher.data.intent ?? ""] ?? "Action completed.",
        });
      } else if (signedFetcher.data.code !== "REAUTH_REQUIRED") {
        notify.error({
          title: "Action Failed",
          description:
            signedFetcher.data.error ?? "Unable to complete signed action.",
        });
      }
    }
  }, [signedFetcher.state, signedFetcher.data]);

  // Toast feedback & modal close for standard actions
  useEffect(() => {
    if (actionFetcher.state === "idle" && actionFetcher.data) {
      if (actionFetcher.data.ok) {
        const labels: Record<string, string> = {
          return: "Requisition returned to requester for correction.",
          reject: "Requisition rejected.",
          "post-to-store": "Requisition posted to Stores queue.",
          recall: "Requisition recalled from Stores queue.",
          "confirm-on-behalf": "Collection confirmed on behalf of requester.",
          "report-problem": "Receipt discrepancy reported to Stores.",
        };
        notify.success({
          title: "Updated",
          description:
            labels[actionFetcher.data.intent ?? ""] ?? "Action completed.",
        });
        setNoteModalIntent(null);
        setNoteText("");
      } else {
        notify.error({
          title: "Action Failed",
          description: actionFetcher.data.error ?? "Unable to complete action.",
        });
      }
    }
  }, [actionFetcher.state, actionFetcher.data]);

  const submitStandardAction = (payload: Record<string, unknown>) => {
    actionFetcher.submit(payload as any, {
      method: "POST",
      encType: "application/json",
    });
  };

  const handleNoteModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModalIntent) return;
    if (noteText.trim().length < 3) {
      notify.error({
        title: "Note Required",
        description: "Please enter at least 3 characters.",
      });
      return;
    }
    submitStandardAction({ intent: noteModalIntent, note: noteText.trim() });
  };

  const isOwner = requisition.requestedById === currentUserId;
  const isBusy = isSignedSubmitting || actionFetcher.state !== "idle";
  const status = requisition.status as string;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header & Status Banner */}
      <div className="bg-card border border-border rounded-md p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-foreground">
              {requisition.requisitionNumber ?? "Draft Requisition"}
            </h1>
            <span
              className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${
                STATUS_BADGE[status] ?? "bg-muted text-foreground border-border"
              }`}
            >
              {status.replaceAll("_", " ")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Requested by{" "}
            <span className="font-medium text-foreground">
              {requisition.requestedBy?.fullName}
            </span>
            {requisition.requestedBy?.rank
              ? ` (${requisition.requestedBy.rank})`
              : ""}{" "}
            • {requisition.department?.name} ({requisition.station?.code})
          </p>
        </div>

        {/* Contextual Role Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Requester: Submit Draft / Returned Requisition */}
          {isOwner &&
            (status === "DRAFT" || status === "RETURNED_FOR_CORRECTION") && (
              <Button
                disabled={isBusy}
                onClick={() => submitSigned({ intent: "submit" })}
                className="rounded-md"
              >
                <ShieldCheck className="h-4 w-4 mr-1.5" />
                Sign & Submit
              </Button>
            )}

          {/* Department Head: Review Pending Staff Requisition (Separation of Duties enforced) */}
          {isDepartmentHead &&
            !isOwner &&
            status === "PENDING_DEPARTMENTAL_APPROVAL" && (
              <>
                <Button
                  disabled={isBusy}
                  onClick={() => submitSigned({ intent: "approve" })}
                  className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  Sign & Approve
                </Button>
                <Button
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => {
                    setNoteText("");
                    setNoteModalIntent("return");
                  }}
                  className="rounded-md"
                >
                  <CornerUpLeft className="h-4 w-4 mr-1.5" />
                  Return
                </Button>
                <Button
                  variant="destructive"
                  disabled={isBusy}
                  onClick={() => {
                    setNoteText("");
                    setNoteModalIntent("reject");
                  }}
                  className="rounded-md"
                >
                  <XCircle className="h-4 w-4 mr-1.5" />
                  Reject
                </Button>
              </>
            )}

          {/* Department Head: Post Approved Requisition to Stores */}
          {isDepartmentHead && status === "APPROVED_BY_DEPARTMENT_HEAD" && (
            <Button
              disabled={isBusy}
              onClick={() => submitStandardAction({ intent: "post-to-store" })}
              className="rounded-md"
            >
              <Send className="h-4 w-4 mr-1.5" />
              Post to Stores
            </Button>
          )}

          {/* Department Head: Recall Posted Requisition before Stores Starts Processing */}
          {isDepartmentHead &&
            status === "PENDING_STORES_VERIFICATION" &&
            !requisition.processingStartedAt && (
              <Button
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  setNoteText("");
                  setNoteModalIntent("recall");
                }}
                className="rounded-md"
              >
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Recall from Stores
              </Button>
            )}

          {/* Requester: Confirm Collection or Report Discrepancy */}
          {isOwner && status === "ISSUED_AWAITING_COLLECTION" && (
            <>
              <Button
                disabled={isBusy}
                onClick={() => submitSigned({ intent: "confirm-collection" })}
                className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <PackageCheck className="h-4 w-4 mr-1.5" />
                Sign & Confirm Collection
              </Button>
              <Button
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  setNoteText("");
                  setNoteModalIntent("report-problem");
                }}
                className="rounded-md"
              >
                <AlertTriangle className="h-4 w-4 mr-1.5" />
                Report Problem
              </Button>
            </>
          )}

          {/* Department Head: Confirm Collection on Behalf of Unresponsive Staff */}
          {isDepartmentHead &&
            !isOwner &&
            status === "ISSUED_AWAITING_COLLECTION" && (
              <Button
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  setNoteText("");
                  setNoteModalIntent("confirm-on-behalf");
                }}
                className="rounded-md"
              >
                <PackageCheck className="h-4 w-4 mr-1.5" />
                Confirm on Behalf
              </Button>
            )}
        </div>
      </div>

      {/* Metadata Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Purpose / Justification
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {requisition.purpose}
          </p>
        </div>
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Required By Date
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {requisition.requiredDate
              ? new Date(requisition.requiredDate).toLocaleDateString()
              : "Not specified"}
          </p>
        </div>
        <div className="bg-card border border-border rounded-md p-4">
          <span className="text-xs text-muted-foreground block">
            Linked Store Issue Voucher
          </span>
          <p className="text-sm font-medium text-foreground mt-1">
            {requisition.siv?.sivNumber
              ? `${requisition.siv.sivNumber} (${requisition.siv.status.replaceAll("_", " ")})`
              : "Not yet issued"}
          </p>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="bg-card border border-border rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">
            Requested Items
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">#</th>
                <th className="text-left px-4 py-2.5">Item Code</th>
                <th className="text-left px-4 py-2.5">Description</th>
                <th className="text-left px-4 py-2.5">Unit</th>
                <th className="text-right px-4 py-2.5">Requested</th>
                <th className="text-right px-4 py-2.5">Issued</th>
                <th className="text-left px-4 py-2.5">Works Order / Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {requisition.items?.map((line: any) => (
                <tr key={line.id}>
                  <td className="px-4 py-3 text-muted-foreground">
                    {line.lineNumber}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {line.item?.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-foreground">
                    {line.item?.name}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {line.unitOfMeasure?.code}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {Number(line.quantityRequested)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {line.quantityIssued !== null &&
                    line.quantityIssued !== undefined
                      ? Number(line.quantityIssued)
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {line.worksOrderNumber
                      ? `WO: ${line.worksOrderNumber} • `
                      : ""}
                    {line.remarks || line.storesRemarks || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Signatures & Audit Timeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Cryptographic Signatures */}
        <div className="bg-card border border-border rounded-md p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              Document Signatures
            </h2>
          </div>
          {requisition.signatures?.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No signatures recorded yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {requisition.signatures?.map((sig: any) => (
                <li
                  key={sig.id}
                  className={`p-3 rounded-md border text-xs ${
                    sig.voidedAt
                      ? "bg-muted/40 border-border opacity-60 line-through"
                      : "bg-background border-border"
                  }`}
                >
                  <div className="flex justify-between font-medium text-foreground">
                    <span>{sig.capacity.replaceAll("_", " ")}</span>
                    <span>{new Date(sig.signedAt).toLocaleString()}</span>
                  </div>
                  <p className="text-muted-foreground mt-0.5">
                    {sig.signerNameSnapshot}
                    {sig.signerRankSnapshot
                      ? ` — ${sig.signerRankSnapshot}`
                      : ""}
                  </p>
                  {sig.voidedReason && (
                    <p className="text-destructive mt-1 no-underline">
                      Voided: {sig.voidedReason}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Workflow Event Timeline */}
        <div className="bg-card border border-border rounded-md p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              Workflow Audit Trail
            </h2>
          </div>
          <ol className="space-y-2.5 border-l-2 border-border ml-2 pl-4">
            {requisition.events?.map((ev: any) => (
              <li key={ev.id} className="text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-foreground">
                    {ev.action.replaceAll("_", " ")}
                  </span>
                  <span className="text-muted-foreground">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-muted-foreground">By {ev.actor?.fullName}</p>
                {ev.note && (
                  <p className="text-foreground/90 mt-0.5 italic">
                    "{ev.note}"
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Mandatory Re-Authentication Modal for Signing Actions */}
      <ReauthModal {...reauthModalProps} />

      {/* Note Prompt Modal for Return / Reject / Recall / On-Behalf / Problem */}
      {noteModalIntent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border rounded-md w-full max-w-md p-6 shadow-lg">
            <h3 className="text-base font-semibold text-foreground">
              {NOTE_MODAL_CONFIG[noteModalIntent].title}
            </h3>
            <p className="text-xs text-muted-foreground mt-1 mb-4">
              {NOTE_MODAL_CONFIG[noteModalIntent].description}
            </p>
            <form onSubmit={handleNoteModalSubmit} className="space-y-4">
              <div>
                <Label htmlFor="action-note">Reason / Remarks</Label>
                <Input
                  id="action-note"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Enter clear details..."
                  className="mt-1 rounded-md"
                  autoFocus
                  required
                />
              </div>
              <div className="flex justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionFetcher.state !== "idle"}
                  onClick={() => setNoteModalIntent(null)}
                  className="rounded-md"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={NOTE_MODAL_CONFIG[noteModalIntent].variant}
                  disabled={actionFetcher.state !== "idle"}
                  className="rounded-md"
                >
                  {actionFetcher.state !== "idle"
                    ? "Saving..."
                    : NOTE_MODAL_CONFIG[noteModalIntent].submitLabel}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
