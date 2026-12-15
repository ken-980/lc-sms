/**
 * @file DepartmentRequisitionsPage.tsx
 * @description Department Staff & Head requisition builder, draft manager, and submission workflow.
 */
import { useCallback, useEffect, useState } from "react";
import { Copy, FilePlus2, Plus, Search, Send, Trash2 } from "lucide-react";
import { useRouteLoaderData } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
// import { SignatureRequiredAlert } from "@/department/components/SignatureRequiredAlert";
import { SignatureRequiredAlert } from "@/departments/components/SignatureRequiredAlert";
import type { DepartmentSessionLoaderData } from "@/departments/types/auth.types.department";
import {
  copyStaffRequisition,
  createStaffRequisitionDraft,
  discardStaffRequisitionDraft,
  fetchStaffRequisitionDetail,
  fetchStaffRequisitions,
  postHeadRequisitionToStore,
  replaceStaffRequisitionItems,
  searchActiveDepartmentItems,
  submitStaffRequisition,
  updateStaffRequisitionHeader,
  type ActiveCatalogueItem,
  type DepartmentRequisition,
  type RequisitionLineInput,
} from "../api/department.requisitions.api";
import { RequisitionSignaturesPanel } from "../components/RequisitionSignaturesPanel";

interface EditableLine extends RequisitionLineInput {
  itemCode: string;
  itemName: string;
  unitOfMeasure: string;
}

/**
 * Renders department requisitions list, active item search, draft editor, and signing actions.
 */
export function DepartmentRequisitionsPage() {
  const rootData = useRouteLoaderData("department-root") as
    | DepartmentSessionLoaderData
    | undefined;
  const isDepartmentHead = Boolean(
    rootData?.user?.roles?.includes("DEPARTMENT_HEAD"),
  );

  const [requisitions, setRequisitions] = useState<DepartmentRequisition[]>([]);
  const [selectedReq, setSelectedReq] = useState<DepartmentRequisition | null>(
    null,
  );
  const [loadingList, setLoadingList] = useState(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [signatureMissingMsg, setSignatureMissingMsg] = useState<string | null>(
    null,
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Draft editor state
  const [purpose, setPurpose] = useState("");
  const [priority, setPriority] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [neededBy, setNeededBy] = useState("");
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Active item search state (no stock/ledger quantities)
  const [itemQuery, setItemQuery] = useState("");
  const [itemResults, setItemResults] = useState<ActiveCatalogueItem[]>([]);
  const [searchingItems, setSearchingItems] = useState(false);

  const syncEditorFromRequisition = (
    req: DepartmentRequisition,
    fallbackLines: EditableLine[] = lines,
  ) => {
    const knownById = new Map(fallbackLines.map((l) => [l.itemId, l]));

    setSelectedReq(req);
    setPurpose(req.purpose);
    setPriority(req.priority === "URGENT" ? "URGENT" : "NORMAL");
    setNeededBy(req.neededBy ? req.neededBy.slice(0, 10) : "");
    setLines(
      req.lines.map((l, idx) => {
        const cached = knownById.get(l.itemId);
        const isPlaceholderName =
          !l.itemName || l.itemName === `Item #${idx + 1}`;
        return {
          itemId: l.itemId,
          itemCode: l.itemCode || cached?.itemCode || "",
          itemName:
            isPlaceholderName && cached?.itemName
              ? cached.itemName
              : l.itemName,
          unitOfMeasure:
            l.unitOfMeasure === "Unit" && cached?.unitOfMeasure
              ? cached.unitOfMeasure
              : l.unitOfMeasure,
          quantityRequested: l.quantityRequested,
          remarks: l.remarks ?? "",
        };
      }),
    );
  };

  const loadRequisitions = useCallback(async () => {
    setLoadingList(true);
    setErrorMessage(null);
    try {
      const list = await fetchStaffRequisitions();
      setRequisitions(list);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Failed to load requisitions.",
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadRequisitions();
  }, [loadRequisitions]);

  // Debounced item search (`GET /staffs/items/search?q=...`)
  useEffect(() => {
    const trimmed = itemQuery.trim();
    if (trimmed.length < 2) {
      setItemResults([]);
      return;
    }

    const timer = window.setTimeout(() => {
      setSearchingItems(true);
      searchActiveDepartmentItems(trimmed)
        .then((items) => setItemResults(items))
        .catch(() => setItemResults([]))
        .finally(() => setSearchingItems(false));
    }, 250);

    return () => window.clearTimeout(timer);
  }, [itemQuery]);

  const handleOpenRequisition = async (id: string) => {
    setErrorMessage(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);
    try {
      const detail = await fetchStaffRequisitionDetail(id);
      syncEditorFromRequisition(detail);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Failed to load requisition details.",
      );
    }
  };

  const handleNewDraft = async () => {
    setErrorMessage(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);
    setSavingDraft(true);
    try {
      const created = await createStaffRequisitionDraft({
        purpose: "Departmental stores requisition",
        priority: "NORMAL",
      });
      syncEditorFromRequisition(created);
      await loadRequisitions();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Could not create requisition draft.",
      );
    } finally {
      setSavingDraft(false);
    }
  };

  const handleAddItemLine = (item: ActiveCatalogueItem) => {
    setLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.itemId === item.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          quantityRequested: copy[existingIdx].quantityRequested + 1,
        };
        return copy;
      }
      return [
        ...prev,
        {
          itemId: item.id,
          itemCode: item.code,
          itemName: item.name,
          unitOfMeasure: item.unitOfMeasure,
          quantityRequested: 1,
          remarks: "",
        },
      ];
    });
    setItemQuery("");
    setItemResults([]);
  };

  const handleSaveDraftChanges =
    async (): Promise<DepartmentRequisition | null> => {
      if (!selectedReq) return null;
      setErrorMessage(null);
      setSignatureMissingMsg(null);
      setSuccessMessage(null);

      if (!purpose.trim()) {
        setErrorMessage("Purpose is required.");
        return null;
      }
      if (lines.length === 0) {
        setErrorMessage("Add at least one catalogue item before saving.");
        return null;
      }

      setSavingDraft(true);
      try {
        await updateStaffRequisitionHeader(selectedReq.id, {
          purpose: purpose.trim(),
          priority,
          neededBy: neededBy || null,
        });

        const updated = await replaceStaffRequisitionItems(
          selectedReq.id,
          lines.map((l) => ({
            itemId: l.itemId,
            quantityRequested: Math.max(1, Number(l.quantityRequested) || 1),
            remarks: l.remarks?.trim() || null,
          })),
        );

        syncEditorFromRequisition(updated);
        setSuccessMessage("Draft saved.");
        await loadRequisitions();
        return updated;
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof ApiError
            ? err.message
            : "Failed to save draft changes.",
        );
        return null;
      } finally {
        setSavingDraft(false);
      }
    };

  const handleSubmitOrPost = async (mode: "STAFF_SUBMIT" | "HEAD_POST_OWN") => {
    const saved = await handleSaveDraftChanges();
    if (!saved) return;

    setSubmittingAction(true);
    setErrorMessage(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);

    try {
      const updated =
        mode === "HEAD_POST_OWN"
          ? await postHeadRequisitionToStore(saved.id)
          : await submitStaffRequisition(saved.id);

      syncEditorFromRequisition(updated);
      setSuccessMessage(
        mode === "HEAD_POST_OWN"
          ? "Requisition signed and posted directly to Stores."
          : "Requisition signed and submitted for Department Head approval.",
      );
      await loadRequisitions();
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 422 &&
        err.code === "SIGNATURE_IMAGE_REQUIRED"
      ) {
        setSignatureMissingMsg(err.message);
      } else {
        setErrorMessage(
          err instanceof ApiError
            ? err.message
            : "Could not sign and submit requisition.",
        );
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCopyRequisition = async (id: string) => {
    setErrorMessage(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);
    try {
      const copied = await copyStaffRequisition(id);
      syncEditorFromRequisition(copied);
      setSuccessMessage("Copied requisition into a new draft.");
      await loadRequisitions();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Could not copy requisition.",
      );
    }
  };

  const handleDiscardDraft = async (id: string) => {
    setErrorMessage(null);
    setSignatureMissingMsg(null);
    setSuccessMessage(null);
    try {
      await discardStaffRequisitionDraft(id);
      if (selectedReq?.id === id) {
        setSelectedReq(null);
        setLines([]);
      }
      setSuccessMessage("Draft discarded.");
      await loadRequisitions();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Only un-numbered drafts can be discarded.",
      );
    }
  };

  const isEditable =
    selectedReq?.status === "DRAFT" || selectedReq?.status === "RETURNED";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Department Requisitions
          </h1>
          <p className="text-xs text-muted-foreground">
            Create, edit, copy, and sign stores requisitions for your
            department.
          </p>
        </div>

        <Button
          type="button"
          disabled={savingDraft}
          onClick={() => void handleNewDraft()}
          className="rounded-md bg-primary text-primary-foreground"
        >
          <FilePlus2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
          New requisition draft
        </Button>
      </div>

      {signatureMissingMsg ? (
        <SignatureRequiredAlert message={signatureMissingMsg} />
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
        {/* Left column: Requisition list */}
        <section className="space-y-3 rounded-md border border-border bg-card p-4 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-semibold text-foreground">
            My Requisitions
          </h2>

          {loadingList ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-md" />
              <Skeleton className="h-16 w-full rounded-md" />
            </div>
          ) : requisitions.length === 0 ? (
            <p className="rounded-md border border-dashed border-border p-4 text-xs text-muted-foreground">
              No requisitions yet. Click &ldquo;New requisition draft&rdquo; to
              begin.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {requisitions.map((req) => {
                const active = selectedReq?.id === req.id;
                return (
                  <div
                    key={req.id}
                    className={
                      active
                        ? "space-y-2 bg-accent/50 p-3 text-xs"
                        : "space-y-2 p-3 text-xs hover:bg-muted/40"
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenRequisition(req.id)}
                        className="text-left"
                      >
                        <div className="font-mono font-semibold text-foreground">
                          {req.requisitionNumber ?? "Un-numbered Draft"}
                        </div>
                        <div className="line-clamp-1 text-muted-foreground">
                          {req.purpose}
                        </div>
                      </button>

                      <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px]">
                        {req.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                      <span>{req.lines.length} item(s)</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyRequisition(req.id)}
                          className="inline-flex items-center gap-1 text-foreground hover:underline"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                        {req.status === "DRAFT" && !req.requisitionNumber ? (
                          <button
                            type="button"
                            onClick={() => void handleDiscardDraft(req.id)}
                            className="inline-flex items-center gap-1 text-destructive hover:underline"
                          >
                            <Trash2 className="h-3 w-3" /> Discard
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right column: Selected requisition detail / draft editor */}
        <section className="space-y-5 rounded-md border border-border bg-card p-5 shadow-xs lg:col-span-7">
          {!selectedReq ? (
            <div className="flex h-64 items-center justify-center rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Select a requisition from the list or start a new draft.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {selectedReq.requisitionNumber ?? "Draft Requisition"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Status:{" "}
                    <strong className="font-mono">{selectedReq.status}</strong>
                  </p>
                </div>
              </div>

              {selectedReq.returnNote ? (
                <div className="rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning">
                  <strong>Returned by Head:</strong> {selectedReq.returnNote}
                </div>
              ) : null}

              {selectedReq.rejectionReason ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive">
                  <strong>Rejected:</strong> {selectedReq.rejectionReason}
                </div>
              ) : null}

              {/* Header Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-3">
                  <Label htmlFor="req-purpose">Purpose *</Label>
                  <Input
                    id="req-purpose"
                    disabled={!isEditable}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="rounded-md"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="req-priority">Priority</Label>
                  <select
                    id="req-priority"
                    disabled={!isEditable}
                    value={priority}
                    onChange={(e) =>
                      setPriority(
                        e.target.value === "URGENT" ? "URGENT" : "NORMAL",
                      )
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="req-needed-by">Needed by</Label>
                  <Input
                    id="req-needed-by"
                    type="date"
                    disabled={!isEditable}
                    value={neededBy}
                    onChange={(e) => setNeededBy(e.target.value)}
                    className="rounded-md"
                  />
                </div>
              </div>

              {/* Active Item Search (no stock/ledger quantities) */}
              {isEditable ? (
                <div className="space-y-2 border-t border-border pt-4">
                  <Label htmlFor="req-item-search">Add catalogue item</Label>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                    />
                    <Input
                      id="req-item-search"
                      placeholder="Search active items by code or name..."
                      value={itemQuery}
                      onChange={(e) => setItemQuery(e.target.value)}
                      className="rounded-md pl-9 text-xs"
                    />
                  </div>

                  {searchingItems ? (
                    <p className="text-[11px] text-muted-foreground">
                      Searching...
                    </p>
                  ) : itemResults.length > 0 ? (
                    <div className="divide-y divide-border rounded-md border border-border bg-background">
                      {itemResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAddItemLine(item)}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-muted"
                        >
                          <span>
                            <strong className="font-mono">{item.code}</strong>{" "}
                            &mdash; {item.name} ({item.unitOfMeasure})
                          </span>
                          <Plus className="h-3.5 w-3.5 text-primary" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Item Lines */}
              <div className="space-y-2 border-t border-border pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Requested Items ({lines.length})
                </h3>

                {lines.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No items added to this requisition yet.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-md border border-border">
                    {lines.map((line, idx) => (
                      <div
                        key={`${line.itemId}-${idx}`}
                        className="grid grid-cols-1 gap-2 p-3 text-xs sm:grid-cols-12 sm:items-center"
                      >
                        <div className="sm:col-span-5">
                          <div className="font-semibold text-foreground">
                            {line.itemName}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {line.itemCode} &bull; {line.unitOfMeasure}
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <Input
                            type="number"
                            min={1}
                            disabled={!isEditable}
                            aria-label={`Quantity for ${line.itemName}`}
                            value={line.quantityRequested}
                            onChange={(e) => {
                              const val = Math.max(
                                1,
                                Number(e.target.value) || 1,
                              );
                              setLines((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, quantityRequested: val }
                                    : item,
                                ),
                              );
                            }}
                            className="h-8 rounded-md font-mono text-xs"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <Input
                            placeholder="Optional remarks"
                            disabled={!isEditable}
                            value={line.remarks ?? ""}
                            onChange={(e) => {
                              const text = e.target.value;
                              setLines((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, remarks: text } : item,
                                ),
                              );
                            }}
                            className="h-8 rounded-md text-xs"
                          />
                        </div>

                        {isEditable ? (
                          <div className="flex justify-end sm:col-span-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${line.itemName}`}
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="h-8 w-8 rounded-md text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Historical Signatures */}
              <RequisitionSignaturesPanel signatures={selectedReq.signatures} />

              {/* Action Footer */}
              {isEditable ? (
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingDraft || submittingAction}
                    onClick={() => void handleSaveDraftChanges()}
                    className="rounded-md text-xs"
                  >
                    {savingDraft ? "Saving..." : "Save draft"}
                  </Button>

                  {isDepartmentHead ? (
                    <Button
                      type="button"
                      disabled={savingDraft || submittingAction}
                      onClick={() => void handleSubmitOrPost("HEAD_POST_OWN")}
                      className="rounded-md bg-primary text-xs text-primary-foreground"
                    >
                      <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                      {submittingAction
                        ? "Posting..."
                        : "Sign & Post to Stores"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      disabled={savingDraft || submittingAction}
                      onClick={() => void handleSubmitOrPost("STAFF_SUBMIT")}
                      className="rounded-md bg-primary text-xs text-primary-foreground"
                    >
                      <Send aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                      {submittingAction
                        ? "Signing..."
                        : "Sign & Submit to Head"}
                    </Button>
                  )}
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
