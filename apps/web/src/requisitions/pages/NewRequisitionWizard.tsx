/**
 * @file NewRequisitionWizard.tsx
 * @description Multi-step wizard for raising departmental requisitions (Store Form 6 workflow).
 */

import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useRouteLoaderData, useSearchParams } from "react-router";
import {
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  FileText,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { notify } from "@/components/toast/Notify";
import { ApiError } from "@/lib/api";
import { SignatureRequiredAlert } from "@/departments/components/SignatureRequiredAlert";
import type { DepartmentSessionLoaderData } from "@/departments/types/auth.types.department";
import { RequisitionStepper } from "../components/RequistionStepper";
import { requisitionApi } from "../api/requisition.api";
import {
  postHeadRequisitionToStore,
  submitStaffRequisition,
} from "../api/department.requisitions.api";
import type {
  ItemMaster,
  RequisitionItemInput,
} from "@/requisitions/types/requisition.types";
import { ReauthModal } from "../reauth/ReauthModal";

interface WizardLineItem extends RequisitionItemInput {
  code?: string;
  itemDescription: string;
  unitLabel: string;
}

const STEPS = [
  { id: "start", label: "Start" },
  { id: "details", label: "Details" },
  { id: "items", label: "Items" },
  { id: "review", label: "Review & Sign" },
  { id: "success", label: "Success" },
];

function resolveItemDescription(item: ItemMaster): string {
  const rec = item as unknown as Record<string, unknown>;
  const candidate =
    rec.description ??
    rec.itemDescription ??
    item.name ??
    rec.itemName ??
    item.code;
  return typeof candidate === "string" && candidate.trim()
    ? candidate.trim()
    : "Item";
}

function resolveUnitLabel(item: ItemMaster): string {
  const uom = item.unitOfMeasure as unknown;
  if (typeof uom === "string" && uom.trim()) {
    return uom.trim();
  }
  if (uom && typeof uom === "object") {
    const rec = uom as Record<string, unknown>;
    const candidate = rec.name ?? rec.code ?? rec.symbol ?? rec.unitName;
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  const rec = item as unknown as Record<string, unknown>;
  const fallback = rec.unit ?? rec.unitName ?? rec.uom;
  return typeof fallback === "string" && fallback.trim()
    ? fallback.trim()
    : "Unit";
}

function toRequisitionItemInputs(
  lines: WizardLineItem[],
): RequisitionItemInput[] {
  return lines.map(({ itemId, quantity, remarks }) => ({
    itemId,
    quantity,
    remarks,
  }));
}

function toDateOnlyString(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

export const NewRequisitionWizard: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const currentStep = searchParams.get("step") || "start";

  const rootData = useRouteLoaderData("department-root") as
    | DepartmentSessionLoaderData
    | undefined;
  const isDepartmentHead = Boolean(
    rootData?.user?.roles?.includes("DEPARTMENT_HEAD"),
  );

  // Wizard state
  const [purpose, setPurpose] = useState("");
  const [requiredDate, setRequiredDate] = useState("");
  const [items, setItems] = useState<WizardLineItem[]>([]);
  const [missingFieldErrors, setMissingFieldErrors] = useState<{
    purpose?: string;
    requiredDate?: string;
  }>({});

  // Item catalog picker state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ItemMaster[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Saved draft ID & Re-auth modal
  const [draftId, setDraftId] = useState<string | null>(null);
  const [showReauth, setShowReauth] = useState(false);
  const [signatureMissingMsg, setSignatureMissingMsg] = useState<string | null>(
    null,
  );
  const [successData, setSuccessData] = useState<{
    referenceNo: string;
    message: string;
  } | null>(null);

  // Always-current snapshot ref for re-auth continuation callbacks
  const latestFormRef = useRef({
    purpose,
    requiredDate,
    items,
    draftId,
  });
  latestFormRef.current = {
    purpose,
    requiredDate,
    items,
    draftId,
  };

  useEffect(() => {
    if (!searchParams.get("step")) {
      setSearchParams({ step: "start" });
    }
  }, [searchParams, setSearchParams]);

  const validateRequiredDetails = (): boolean => {
    const trimmedPurpose = purpose.trim();
    const normalizedDate = toDateOnlyString(requiredDate);
    const nextErrors: { purpose?: string; requiredDate?: string } = {};

    if (!trimmedPurpose) {
      nextErrors.purpose = "Purpose of requisition is required.";
    }
    if (!normalizedDate) {
      nextErrors.requiredDate = "Required date is required.";
    }

    setMissingFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSearchItems = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const results = await requisitionApi.searchItems(q);
      setSearchResults(results);
    } catch {
      notify.error({
        title: "Search Failed",
        description: "Could not search item master.",
      });
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddItem = (item: ItemMaster) => {
    if (items.some((i) => i.itemId === item.id)) {
      notify.warning({
        title: "Item Already Added",
        description: "This item is already in your requisition list.",
      });
      return;
    }

    setItems([
      ...items,
      {
        itemId: item.id,
        code: item.code,
        itemDescription: resolveItemDescription(item),
        unitLabel: resolveUnitLabel(item),
        quantity: 1,
        remarks: "",
      },
    ]);
    setSearchQuery("");
    setSearchResults([]);
  };

  const handleSaveDraft = async (): Promise<string | null> => {
    try {
      const normalizedDate = toDateOnlyString(requiredDate);
      const payload = {
        purpose: purpose.trim() || "General Requisition",
        ...(normalizedDate ? { requiredDate: normalizedDate } : {}),
        items: toRequisitionItemInputs(items),
      };
      if (draftId) {
        await requisitionApi.updateDraft(draftId, payload);
        notify.success({
          title: "Draft Saved",
          description: "Your requisition draft has been saved successfully.",
        });
        return draftId;
      }
      const created = await requisitionApi.createDraft(payload);
      setDraftId(created.id);
      notify.success({
        title: "Draft Saved",
        description: "Your requisition draft has been saved successfully.",
      });
      return created.id;
    } catch (err: unknown) {
      notify.error({
        title: "Error",
        description:
          err instanceof ApiError
            ? err.message
            : "Failed to save draft requisition.",
      });
      return null;
    }
  };

  const handleProceedToNext = async () => {
    if (currentStep === "start") {
      setSearchParams({ step: "details" });
    } else if (currentStep === "details") {
      if (!validateRequiredDetails()) {
        notify.warning({
          title: "Missing Information",
          description: "Please provide both a purpose and a required date.",
        });
        return;
      }
      setSearchParams({ step: "items" });
    } else if (currentStep === "items") {
      if (!validateRequiredDetails()) {
        notify.warning({
          title: "Missing Details",
          description: "Please complete the purpose and required date first.",
        });
        setSearchParams({ step: "details" });
        return;
      }
      if (items.length === 0) {
        notify.warning({
          title: "No Items Added",
          description: "Please add at least one item to your requisition.",
        });
        return;
      }
      const savedId = await handleSaveDraft();
      if (!savedId) return;
      setSearchParams({ step: "review" });
    }
  };

  const handleSignAndSubmit = () => {
    setSignatureMissingMsg(null);
    if (!validateRequiredDetails()) {
      notify.warning({
        title: "Missing Information",
        description:
          "Please fill in the highlighted purpose and required date before signing.",
      });
      setSearchParams({ step: "details" });
      return;
    }
    if (items.length === 0) {
      notify.warning({
        title: "No Items Added",
        description: "Please add at least one item before signing.",
      });
      setSearchParams({ step: "items" });
      return;
    }
    setShowReauth(true);
  };

  const handleReauthSuccess = async () => {
    setSignatureMissingMsg(null);
    const snapshot = latestFormRef.current;
    const currentPurpose = snapshot.purpose.trim();
    const currentDate = toDateOnlyString(snapshot.requiredDate);
    const currentItems = toRequisitionItemInputs(snapshot.items);

    if (!currentPurpose || !currentDate) {
      setMissingFieldErrors({
        ...(currentPurpose
          ? {}
          : { purpose: "Purpose of requisition is required." }),
        ...(currentDate ? {} : { requiredDate: "Required date is required." }),
      });
      setSearchParams({ step: "details" });
      notify.warning({
        title: "Missing Information",
        description:
          "Purpose and required date are required before submitting.",
      });
      return;
    }

    try {
      const payload = {
        purpose: currentPurpose,
        requiredDate: currentDate,
        items: currentItems,
      };

      let targetId = snapshot.draftId;
      if (targetId) {
        await requisitionApi.updateDraft(targetId, payload);
      } else {
        const created = await requisitionApi.createDraft(payload);
        targetId = created.id;
        setDraftId(targetId);
      }

      const submitted = isDepartmentHead
        ? await postHeadRequisitionToStore(targetId)
        : await submitStaffRequisition(targetId);

      setSuccessData({
        referenceNo: submitted.requisitionNumber || targetId,
        message: isDepartmentHead
          ? "Requisition signed and posted directly to Stores."
          : "Requisition signed and submitted for Department Head approval.",
      });
      setSearchParams({ step: "success" });
      notify.success({
        title: isDepartmentHead ? "Posted to Stores" : "Submitted",
        description: isDepartmentHead
          ? "Requisition signed and posted directly to Stores."
          : "Requisition successfully submitted for approval.",
      });
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 422 &&
        err.code === "SIGNATURE_IMAGE_REQUIRED"
      ) {
        setSignatureMissingMsg(err.message);
        notify.error({
          title: "Signature Required",
          description: err.message,
        });
        return;
      }

      notify.error({
        title: "Submission Failed",
        description:
          err instanceof ApiError
            ? err.message
            : "Could not submit requisition.",
      });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Raise Store Requisition (Store Form 6)
        </h1>
        <Button
          variant="outline"
          onClick={() => navigate("/department/dashboard")}
          className="rounded-md"
        >
          Back to Dashboard
        </Button>
      </div>

      {signatureMissingMsg ? (
        <SignatureRequiredAlert message={signatureMissingMsg} />
      ) : null}

      <RequisitionStepper steps={STEPS} currentStepId={currentStep} />

      <div className="bg-card border border-border rounded-md p-6 shadow-xs">
        {/* STEP 1: START */}
        {currentStep === "start" && (
          <div className="space-y-6">
            <h2 className="text-sm font-semibold text-foreground">
              Start New Requisition
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                onClick={() => setSearchParams({ step: "details" })}
                className="border border-border rounded-md p-6 cursor-pointer hover:border-primary transition-all bg-muted/20 hover:bg-muted/40"
              >
                <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                  <Plus className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-foreground">
                  Start from scratch
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Fill in purpose, required date, and add items manually.
                </p>
              </div>

              <div
                onClick={() =>
                  notify.info({
                    title: "Feature",
                    description:
                      "Past requisitions copy feature available soon.",
                  })
                }
                className="border border-border rounded-md p-6 cursor-pointer hover:border-primary transition-all bg-muted/20 hover:bg-muted/40"
              >
                <div className="h-10 w-10 rounded-full bg-highlight/20 text-highlight-foreground flex items-center justify-center mb-3">
                  <FileText className="h-5 w-5 text-foreground" />
                </div>
                <h3 className="font-semibold text-foreground">
                  Copy a past requisition
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Duplicate item lines from an existing or past requisition.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <Button
                onClick={handleProceedToNext}
                className="rounded-md bg-primary text-primary-foreground"
              >
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: DETAILS */}
        {currentStep === "details" && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-foreground">
              Requisition Details
            </h2>
            <div>
              <Label>Issued To (Issuing Store)</Label>
              <Input
                value="Lands Commission — Greater Accra Head Office"
                disabled
                className="mt-1 rounded-md bg-muted"
              />
            </div>
            <div>
              <Label htmlFor="purpose">Purpose of Requisition *</Label>
              <Input
                id="purpose"
                placeholder="e.g. Quarterly office stationery restock"
                value={purpose}
                aria-invalid={Boolean(missingFieldErrors.purpose)}
                onChange={(e) => {
                  setPurpose(e.target.value);
                  if (missingFieldErrors.purpose) {
                    setMissingFieldErrors((prev) => ({
                      ...prev,
                      purpose: undefined,
                    }));
                  }
                }}
                className={`mt-1 rounded-md ${
                  missingFieldErrors.purpose
                    ? "border-destructive ring-1 ring-destructive"
                    : ""
                }`}
              />
              {missingFieldErrors.purpose ? (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {missingFieldErrors.purpose}
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="requiredDate">Required Date *</Label>
              <Input
                id="requiredDate"
                type="date"
                value={requiredDate}
                aria-invalid={Boolean(missingFieldErrors.requiredDate)}
                onChange={(e) => {
                  setRequiredDate(e.target.value);
                  if (missingFieldErrors.requiredDate) {
                    setMissingFieldErrors((prev) => ({
                      ...prev,
                      requiredDate: undefined,
                    }));
                  }
                }}
                className={`mt-1 rounded-md ${
                  missingFieldErrors.requiredDate
                    ? "border-destructive ring-1 ring-destructive"
                    : ""
                }`}
              />
              {missingFieldErrors.requiredDate ? (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {missingFieldErrors.requiredDate}
                </p>
              ) : null}
            </div>

            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                onClick={() => setSearchParams({ step: "start" })}
                className="rounded-md"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
              <Button
                onClick={handleProceedToNext}
                className="rounded-md bg-primary text-primary-foreground"
              >
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: ITEMS */}
        {currentStep === "items" && (
          <div className="space-y-6">
            <h2 className="text-sm font-semibold text-foreground">
              Add Store Items
            </h2>

            <div className="relative">
              <Label>Search Item Master</Label>
              <Input
                placeholder="Type item name or code (e.g. A4 Paper)"
                value={searchQuery}
                onChange={(e) => handleSearchItems(e.target.value)}
                className="mt-1 rounded-md"
              />
              {isSearching && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Searching items...
                </p>
              )}
              {searchResults.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-card border border-border rounded-md shadow-lg max-h-60 overflow-y-auto">
                  {searchResults.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleAddItem(item)}
                      className="p-3 hover:bg-muted cursor-pointer flex justify-between items-center border-b border-border last:border-0"
                    >
                      <div>
                        <p className="text-xs font-mono font-medium text-muted-foreground">
                          {item.code}
                        </p>
                        <p className="text-sm font-medium text-foreground">
                          {resolveItemDescription(item)}
                        </p>
                      </div>
                      <span className="text-xs bg-muted px-2 py-1 rounded-md text-muted-foreground">
                        {resolveUnitLabel(item)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Added Items Table */}
            <div className="border border-border rounded-md overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border uppercase font-medium text-muted-foreground">
                  <tr>
                    <th className="p-3">Item Description</th>
                    <th className="p-3">Unit</th>
                    <th className="p-3 w-28">Quantity</th>
                    <th className="p-3">Remarks / Works Order</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-6 text-center text-muted-foreground"
                      >
                        No items added yet. Search above to add items.
                      </td>
                    </tr>
                  ) : (
                    items.map((line, idx) => (
                      <tr key={line.itemId}>
                        <td className="p-3 font-medium text-foreground">
                          <div>{line.itemDescription}</div>
                          {line.code ? (
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {line.code}
                            </div>
                          ) : null}
                        </td>
                        <td className="p-3 text-muted-foreground">
                          {line.unitLabel}
                        </td>
                        <td className="p-3">
                          <Input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 1;
                              setItems(
                                items.map((i, iIdx) =>
                                  iIdx === idx ? { ...i, quantity: val } : i,
                                ),
                              );
                            }}
                            className="h-8 rounded-md"
                          />
                        </td>
                        <td className="p-3">
                          <Input
                            placeholder="Optional remark"
                            value={line.remarks || ""}
                            onChange={(e) => {
                              setItems(
                                items.map((i, iIdx) =>
                                  iIdx === idx
                                    ? { ...i, remarks: e.target.value }
                                    : i,
                                ),
                              );
                            }}
                            className="h-8 rounded-md"
                          />
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setItems(items.filter((_, iIdx) => iIdx !== idx))
                            }
                            className="h-8 w-8 p-0 rounded-md text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                onClick={() => setSearchParams({ step: "details" })}
                className="rounded-md"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => void handleSaveDraft()}
                  className="rounded-md"
                >
                  Save Draft
                </Button>
                <Button
                  onClick={() => void handleProceedToNext()}
                  className="rounded-md bg-primary text-primary-foreground"
                >
                  Review & Sign <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: REVIEW & SIGN */}
        {currentStep === "review" && (
          <div className="space-y-6">
            <h2 className="text-sm font-semibold text-foreground">
              Review Requisition Summary
            </h2>

            <div className="bg-muted/30 p-4 rounded-md space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Purpose:</span>
                <span className="font-medium text-foreground">{purpose}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Required Date:</span>
                <span className="font-medium text-foreground">
                  {requiredDate}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Line Items:</span>
                <span className="font-medium text-foreground">
                  {items.length} items
                </span>
              </div>
            </div>

            <div className="border border-border rounded-md p-4 bg-card">
              <p className="text-xs font-semibold text-foreground mb-2">
                Legal Declaration & Signature
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                By signing below, you certify that the requested stores are
                required for official use in accordance with Store Regulations.
              </p>
              <Button
                onClick={handleSignAndSubmit}
                className="rounded-md bg-primary text-primary-foreground w-full"
              >
                {isDepartmentHead
                  ? "Sign & Post to Stores"
                  : "Sign & Submit Requisition"}
              </Button>
            </div>

            <div className="flex justify-between pt-4">
              <Button
                variant="outline"
                onClick={() => setSearchParams({ step: "items" })}
                className="rounded-md"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
            </div>
          </div>
        )}

        {/* STEP 5: SUCCESS */}
        {currentStep === "success" && successData && (
          <div className="text-center space-y-6 py-8">
            <div className="h-16 w-16 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {isDepartmentHead
                  ? "Requisition Posted to Stores!"
                  : "Requisition Successfully Submitted!"}
              </h2>
              <p className="text-xs font-mono text-primary mt-1">
                Reference: {successData.referenceNo}
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                {successData.message}
              </p>
            </div>

            <div className="flex justify-center gap-4 pt-4">
              <Button
                variant="outline"
                onClick={() => navigate("/department/dashboard")}
                className="rounded-md"
              >
                Back to Dashboard
              </Button>
              <Button
                onClick={() => navigate("/department/requisitions")}
                className="rounded-md bg-primary text-primary-foreground"
              >
                View My Requisitions
              </Button>
            </div>
          </div>
        )}
      </div>

      <ReauthModal
        isOpen={showReauth}
        onClose={() => setShowReauth(false)}
        onSuccess={handleReauthSuccess}
        title="Re-authenticate to Sign Requisition"
      />
    </div>
  );
};
