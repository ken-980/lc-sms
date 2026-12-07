/**
 * @file HeadApprovalInboxPage.tsx
 * @description Department Head approval inbox for reviewing, approving, returning, or rejecting staff requisitions.
 */

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { CheckCircle2, RotateCcw, Eye, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/toast/Notify";
import { ApiError } from "@/lib/api";
import { requisitionApi } from "../api/requisition.api";
import type { Requisition } from "@/requisitions/types/requisition.types";
import { ReauthModal } from "../reauth/ReauthModal";

export const HeadApprovalInboxPage: React.FC = () => {
  const navigate = useNavigate();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [search, setSearch] = useState("");
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<
    "APPROVE" | "RETURN" | "REJECT" | null
  >(null);
  const [actionNote, setActionNote] = useState("");
  const [showReauth, setShowReauth] = useState(false);

  const fetchQueue = async () => {
    try {
      const data = await requisitionApi.getMyRequisitions();
      // Filter for pending department approval
      setRequisitions(data.filter((r) => r.status === "PENDING_HEAD_APPROVAL"));
    } catch {
      notify.error({
        title: "Error",
        description: "Could not load approval queue.",
      });
    }
  };

  useEffect(() => {
    let cancelled = false;

    requisitionApi
      .getMyRequisitions()
      .then((data) => {
        if (!cancelled) {
          setRequisitions(
            data.filter((r) => r.status === "PENDING_HEAD_APPROVAL"),
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          notify.error({
            title: "Error",
            description: "Could not load approval queue.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleActionClick = (
    id: string,
    type: "APPROVE" | "RETURN" | "REJECT",
  ) => {
    setSelectedReqId(id);
    setActionType(type);
    if (type === "APPROVE") {
      setShowReauth(true);
    }
  };

  const handleExecuteAction = async () => {
    if (!selectedReqId || !actionType) return;
    try {
      if (actionType === "APPROVE") {
        await requisitionApi.approveRequisition(selectedReqId);
        // Automatically post to store after head approval
        await requisitionApi.postToStore(selectedReqId);
        notify.success({
          title: "Approved & Posted",
          description: "Requisition approved and posted to Stores.",
        });
      } else if (actionType === "RETURN") {
        if (!actionNote.trim()) {
          notify.warning({
            title: "Note Required",
            description:
              "Please provide a note explaining what needs correction.",
          });
          return;
        }
        await requisitionApi.returnRequisition(selectedReqId, actionNote);
        notify.success({
          title: "Returned",
          description: "Requisition returned to staff for revision.",
        });
      } else if (actionType === "REJECT") {
        if (!actionNote.trim()) {
          notify.warning({
            title: "Reason Required",
            description: "Please provide a rejection reason.",
          });
          return;
        }
        await requisitionApi.rejectRequisition(selectedReqId, actionNote);
        notify.success({
          title: "Rejected",
          description: "Requisition has been rejected.",
        });
      }
      setSelectedReqId(null);
      setActionType(null);
      setActionNote("");
      fetchQueue();
    } catch (err: unknown) {
      notify.error({
        title: "Action Failed",
        description:
          err instanceof ApiError
            ? err.message
            : "Could not complete action.",
      });
    }
  };

  const filtered = requisitions.filter(
    (r) =>
      r.referenceNo.toLowerCase().includes(search.toLowerCase()) ||
      r.requesterName.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Department Approval Inbox
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Review and approve staff requisitions awaiting department
            endorsement.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by ref or staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 rounded-md"
          />
        </div>
      </div>

      <div className="bg-card border border-border rounded-md overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/40 border-b border-border uppercase font-medium text-muted-foreground">
            <tr>
              <th className="p-3">Reference No.</th>
              <th className="p-3">Requester</th>
              <th className="p-3">Purpose</th>
              <th className="p-3">Required Date</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-8 text-center text-muted-foreground"
                >
                  No requisitions currently awaiting your approval.
                </td>
              </tr>
            ) : (
              filtered.map((req) => (
                <tr key={req.id} className="hover:bg-muted/20">
                  <td className="p-3 font-mono font-medium text-foreground">
                    {req.referenceNo}
                  </td>
                  <td className="p-3 font-medium text-foreground">
                    {req.requesterName}
                  </td>
                  <td className="p-3 text-muted-foreground truncate max-w-xs">
                    {req.purpose}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {new Date(req.requiredDate).toLocaleDateString()}
                  </td>
                  <td className="p-3">
                    <span className="inline-flex rounded-md bg-warning/20 px-2.5 py-0.5 text-xs font-medium text-warning-foreground dark:text-warning">
                      Pending Approval
                    </span>
                  </td>
                  <td className="p-3 text-right space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        navigate(`/department/requisitions/${req.id}`)
                      }
                      className="h-8 rounded-md"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" /> View
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleActionClick(req.id, "APPROVE")}
                      className="h-8 rounded-md bg-primary text-primary-foreground"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleActionClick(req.id, "RETURN")}
                      className="h-8 rounded-md text-warning border-warning/40 hover:bg-warning/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1" /> Return
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Return/Reject Modal Dialog */}
      {actionType && actionType !== "APPROVE" && selectedReqId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border rounded-md w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-semibold text-foreground">
              {actionType === "RETURN"
                ? "Return Requisition with Feedback"
                : "Reject Requisition"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Please specify the reason or corrections needed for this
              requisition.
            </p>
            <textarea
              className="w-full h-24 rounded-md border border-input bg-background p-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder="Enter note..."
              value={actionNote}
              onChange={(e) => setActionNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setActionType(null);
                  setSelectedReqId(null);
                  setActionNote("");
                }}
                className="rounded-md"
              >
                Cancel
              </Button>
              <Button
                onClick={handleExecuteAction}
                className={
                  actionType === "REJECT"
                    ? "bg-destructive text-destructive-foreground rounded-md"
                    : "bg-primary text-primary-foreground rounded-md"
                }
              >
                Confirm {actionType}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReauthModal
        isOpen={showReauth}
        onClose={() => setShowReauth(false)}
        onSuccess={handleExecuteAction}
        title="Re-authenticate to Approve Requisition"
      />
    </div>
  );
};
