/**
 * @file NewReceiptWizardPage.tsx
 * @description Multi-step Stores Receipt Voucher wizard with draft autosave, contract prefill, raw photo upload, and re-auth submission.
 */
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formatGhs,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import {
  fetchContractDetail,
  fetchContractOutstandingLines,
  fetchContracts,
  fetchItemConversions,
  searchStoreItems,
} from "../../api/stores.stock.api";
import {
  createSrvDraft,
  fetchSrvDetail,
  replaceSrvLines,
  submitSrvForVerification,
  uploadSrvDocumentPhoto,
} from "../../api/stores.srv.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type {
  ContractSummary,
  DocumentKind,
  ItemConversion,
  StoreItem,
} from "../../types/stock.types";
import type { SrvDetail, SrvLineInput, SrvSource } from "../../types/srv.types";

const STEPS = [
  "Source",
  "Header",
  "Invoice",
  "Lines",
  "Documents",
  "Review & sign",
  "Success",
] as const;

interface StagedDoc {
  id: string;
  file: File;
  previewUrl: string;
  kind: DocumentKind;
}

const DRAFT_STORAGE_PREFIX = "lc_sms_srv_draft_";

/**
 * Renders `/storekeeper/receipts/new`.
 */
export function NewReceiptWizardPage() {
  const [searchParams] = useSearchParams();
  const resumeDraftId = searchParams.get("draftId");

  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const recorderName = rootData?.user?.fullName ?? "Storekeeper";
  const recorderRank = rootData?.user?.rank ?? "";

  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(resumeDraftId);
  const [source, setSource] = useState<SrvSource>("CONTRACT_DELIVERY");

  // Header
  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [contractId, setContractId] = useState("");
  const [contractHasPhoto, setContractHasPhoto] = useState<boolean>(true);
  const [receiptDate, setReceiptDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [receivedFrom, setReceivedFrom] = useState("");
  const [onAccountOf, setOnAccountOf] = useState("");
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState("");
  const [returnVoucherNumber, setReturnVoucherNumber] = useState("");

  // Invoice (no NHIL or GETFund fields)
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [supplierTin, setSupplierTin] = useState("");
  const [taxExclusiveTotal, setTaxExclusiveTotal] = useState("0");
  const [vatAmount, setVatAmount] = useState("0");
  const [invoiceTotal, setInvoiceTotal] = useState("0");

  // Lines
  const [catalog, setCatalog] = useState<StoreItem[]>([]);
  const [conversionsByItem, setConversionsByItem] = useState<
    Record<string, ItemConversion[]>
  >({});
  const [lines, setLines] = useState<SrvLineInput[]>([
    {
      itemId: "",
      toBaseFactor: 1,
      receivedQty: 1,
      acceptedQty: 1,
      rejectedQty: 0,
      unitPrice: 0,
    },
  ]);
  const [accountingOpenIndex, setAccountingOpenIndex] = useState<number | null>(
    null,
  );

  // Documents
  const [stagedDocs, setStagedDocs] = useState<StagedDoc[]>([]);
  const [viewerDoc, setViewerDoc] = useState<StagedDoc | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Submission
  const [submittedSrv, setSubmittedSrv] = useState<SrvDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [autosaveMsg, setAutosaveMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchContracts({ status: "ACTIVE" })
      .then((res) => setContracts(res.items))
      .catch(() => {});
    void searchStoreItems()
      .then((items) => setCatalog(items))
      .catch(() => {});
  }, []);

  // Resume existing draft from server or localStorage
  useEffect(() => {
    if (!resumeDraftId) return;
    let active = true;
    void fetchSrvDetail(resumeDraftId)
      .then((srv) => {
        if (!active) return;
        setDraftId(srv.id);
        setSource(srv.source);
        setContractId(srv.contractId ?? "");
        setReceiptDate(srv.receiptDate?.slice(0, 10) ?? receiptDate);
        setReceivedFrom(srv.receivedFrom ?? "");
        setOnAccountOf(srv.onAccountOf ?? "");
        setDeliveryNoteNumber(srv.deliveryNoteNumber ?? "");
        setReturnVoucherNumber(srv.returnVoucherNumber ?? "");
        if (srv.invoice) {
          setInvoiceNumber(srv.invoice.invoiceNumber);
          setInvoiceDate(srv.invoice.invoiceDate?.slice(0, 10) ?? "");
          setSupplierTin(srv.invoice.supplierTin);
          setTaxExclusiveTotal(String(srv.invoice.taxExclusiveTotal));
          setVatAmount(String(srv.invoice.vatAmount));
          setInvoiceTotal(String(srv.invoice.invoiceTotal));
        }
        if (srv.lines?.length) setLines(srv.lines);
      })
      .catch(() => {
        const cached = localStorage.getItem(
          DRAFT_STORAGE_PREFIX + resumeDraftId,
        );
        if (!cached) return;
        try {
          const parsed = JSON.parse(cached) as Record<string, unknown>;
          if (parsed.receivedFrom) setReceivedFrom(String(parsed.receivedFrom));
          if (Array.isArray(parsed.lines))
            setLines(parsed.lines as SrvLineInput[]);
        } catch {
          // ignore
        }
      });
    return () => {
      active = false;
    };
  }, [resumeDraftId]);

  // Autosave local draft snapshot
  useEffect(() => {
    const key = DRAFT_STORAGE_PREFIX + (draftId ?? "new");
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            source,
            contractId,
            receiptDate,
            receivedFrom,
            onAccountOf,
            deliveryNoteNumber,
            invoiceNumber,
            lines,
          }),
        );
        setAutosaveMsg("Draft autosaved");
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    draftId,
    source,
    contractId,
    receiptDate,
    receivedFrom,
    onAccountOf,
    deliveryNoteNumber,
    invoiceNumber,
    lines,
  ]);

  const handleSelectContract = async (id: string) => {
    setContractId(id);
    if (!id) {
      setContractHasPhoto(true);
      return;
    }
    try {
      const detail = await fetchContractDetail(id);
      setReceivedFrom(detail.supplierName);
      setContractHasPhoto(
        detail.hasPhoto === true || (detail.documents?.length ?? 0) > 0,
      );
    } catch {
      // ignore
    }
  };

  const handlePrefillFromContract = async () => {
    if (!contractId) return;
    setBusy(true);
    setError(null);
    try {
      const outstanding = await fetchContractOutstandingLines(contractId);
      if (outstanding.length > 0) {
        setLines(
          outstanding.map((l) => ({
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            unitId: l.unitId,
            unitSymbol: l.unitSymbol,
            toBaseFactor: 1,
            receivedQty: l.remainingQuantity ?? l.orderedQuantity,
            acceptedQty: l.remainingQuantity ?? l.orderedQuantity,
            rejectedQty: 0,
            unitPrice: l.unitPrice,
          })),
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not prefill contract lines.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLineItemChange = async (index: number, itemId: string) => {
    const item = catalog.find((c) => c.id === itemId);
    setLines((prev) =>
      prev.map((row, i) =>
        i === index
          ? {
              ...row,
              itemId,
              itemCode: item?.code,
              itemName: item?.name,
              baseUnitSymbol: item?.baseUnitSymbol,
              unitId: item?.baseUnitId,
              unitSymbol: item?.baseUnitSymbol,
              toBaseFactor: 1,
            }
          : row,
      ),
    );
    if (itemId && !conversionsByItem[itemId]) {
      const convs = await fetchItemConversions(itemId).catch(() => []);
      setConversionsByItem((prev) => ({ ...prev, [itemId]: convs }));
    }
  };

  const estimatedTotal = useMemo(
    () =>
      lines.reduce(
        (sum, l) =>
          sum + (Number(l.acceptedQty) || 0) * (Number(l.unitPrice) || 0),
        0,
      ),
    [lines],
  );

  const exclusiveNum = Number(taxExclusiveTotal) || 0;
  const vatNum = Number(vatAmount) || 0;
  const totalNum = Number(invoiceTotal) || 0;
  const invoiceMismatch =
    invoiceNumber.trim().length > 0 &&
    Math.abs(exclusiveNum + vatNum - totalNum) > 0.01;

  const ensureDraftOnServer = async (): Promise<string> => {
    if (draftId) return draftId;
    const created = await createSrvDraft({
      source,
      receiptDate,
      receivedFrom: receivedFrom.trim() || "Supplier",
      onAccountOf: onAccountOf.trim() || "Station Stock",
      ...(contractId ? { contractId } : {}),
      ...(deliveryNoteNumber.trim()
        ? { deliveryNoteNumber: deliveryNoteNumber.trim() }
        : {}),
      ...(returnVoucherNumber.trim()
        ? { returnVoucherNumber: returnVoucherNumber.trim() }
        : {}),
      ...(invoiceNumber.trim()
        ? {
            invoice: {
              invoiceNumber: invoiceNumber.trim(),
              invoiceDate: invoiceDate || receiptDate,
              supplierTin: supplierTin.trim(),
              taxExclusiveTotal: exclusiveNum,
              vatAmount: vatNum,
              invoiceTotal: totalNum,
            },
          }
        : {}),
    });
    setDraftId(created.id);
    return created.id;
  };

  const goNext = async () => {
    setError(null);

    // Step guards
    if (step === 1 && !receivedFrom.trim()) {
      setError("Received from is required.");
      return;
    }
    if (step === 2 && source === "CONTRACT_DELIVERY" && !invoiceNumber.trim()) {
      setError("Tax invoice number is required for contract deliveries.");
      return;
    }
    if (step === 4 && source === "CONTRACT_DELIVERY") {
      const hasInvoicePhoto = stagedDocs.some((d) => d.kind === "TAX_INVOICE");
      if (!hasInvoicePhoto) {
        setError("At least one Tax invoice photo is required.");
        return;
      }
    }

    setBusy(true);
    try {
      const id = await ensureDraftOnServer();
      if (step === 3) {
        const validLines = lines.filter((l) => l.itemId && l.receivedQty > 0);
        if (validLines.length === 0) {
          setError("Add at least one receipt line with an item and quantity.");
          return;
        }
        await replaceSrvLines(id, validLines);
      }
      if (step === 4 && stagedDocs.length > 0) {
        for (let i = 0; i < stagedDocs.length; i += 1) {
          const doc = stagedDocs[i];
          await uploadSrvDocumentPhoto(id, doc.file, {
            kind: doc.kind,
            page: i + 1,
          });
        }
      }
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not save draft step.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSignAndSubmit = async () => {
    setError(null);
    setBusy(true);
    try {
      const id = await ensureDraftOnServer();
      const submitted = await submitSrvForVerification(id);
      setSubmittedSrv(submitted);
      setStep(6);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not submit receipt for verification.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            New Receipt (SRV Wizard)
          </h1>
          <p className="text-xs text-muted-foreground">
            Step {step + 1} of {STEPS.length}: <strong>{STEPS[step]}</strong>
            {autosaveMsg ? ` • ${autosaveMsg}` : ""}
          </p>
        </div>
        <Link
          to="/storekeeper/receipts"
          className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
        >
          Back to Receipts
        </Link>
      </div>

      {/* Stepper */}
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, idx) => (
          <li
            key={label}
            className={
              idx === step
                ? "rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                : idx < step
                  ? "rounded-md border border-border bg-muted px-3 py-1.5 text-xs font-medium text-foreground"
                  : "rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground"
            }
          >
            {idx + 1}. {label}
          </li>
        ))}
      </ol>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Step 0: Source */}
      {step === 0 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Select Receipt Source</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["CONTRACT_DELIVERY", "Contract delivery (recommended)"],
                ["RETURN", "Return"],
                ["TRANSFER_IN", "Transfer in"],
                ["DONATION", "Donation"],
                ["OTHER", "Other"],
              ] as [SrvSource, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSource(val)}
                className={
                  source === val
                    ? "rounded-md border-2 border-primary bg-primary/10 p-4 text-left text-xs font-semibold"
                    : "rounded-md border border-border bg-background p-4 text-left text-xs hover:bg-muted"
                }
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Step 1: Header */}
      {step === 1 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Receipt Header</h2>

          {source === "CONTRACT_DELIVERY" ? (
            <div className="space-y-1">
              <label className="text-xs font-medium">Contract</label>
              <select
                value={contractId}
                onChange={(e) => void handleSelectContract(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="">Select contract...</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractNumber} — {c.supplierName}
                  </option>
                ))}
              </select>
              {!contractHasPhoto ? (
                <p className="flex items-center gap-1.5 pt-1 text-xs text-amber-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Server requires a contract photo before the first receipt.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">Receipt Date</label>
              <Input
                type="date"
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Received From</label>
              <Input
                value={receivedFrom}
                onChange={(e) => setReceivedFrom(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">On Account Of</label>
              <Input
                value={onAccountOf}
                onChange={(e) => setOnAccountOf(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">
                Delivery Note Number
              </label>
              <Input
                value={deliveryNoteNumber}
                onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
            {source === "RETURN" ? (
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium">
                  Voucher Number Being Returned Against
                </label>
                <Input
                  value={returnVoucherNumber}
                  onChange={(e) => setReturnVoucherNumber(e.target.value)}
                  className="h-9 rounded-md font-mono text-xs"
                />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Step 2: Invoice (no NHIL or GETFund fields) */}
      {step === 2 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Tax Invoice Details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Invoice Number</label>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Invoice Date</label>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Supplier TIN</label>
              <Input
                value={supplierTin}
                onChange={(e) => setSupplierTin(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">
                Tax-Exclusive Total (GHS)
              </label>
              <Input
                type="number"
                step="0.01"
                value={taxExclusiveTotal}
                onChange={(e) => setTaxExclusiveTotal(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">VAT (GHS)</label>
              <Input
                type="number"
                step="0.01"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Invoice Total (GHS)</label>
              <Input
                type="number"
                step="0.01"
                value={invoiceTotal}
                onChange={(e) => setInvoiceTotal(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>
          </div>

          {invoiceMismatch ? (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/15 p-2.5 text-xs text-foreground">
              Hint: Tax-exclusive ({formatGhs(exclusiveNum)}) + VAT (
              {formatGhs(vatNum)}) = {formatGhs(exclusiveNum + vatNum)}, which
              differs from the invoice total ({formatGhs(totalNum)}).
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Step 3: Lines */}
      {step === 3 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Receipt Lines</h2>
            <div className="flex gap-2">
              {contractId ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handlePrefillFromContract()}
                  className="h-8 rounded-md text-xs"
                >
                  Prefill from contract
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      itemId: "",
                      toBaseFactor: 1,
                      receivedQty: 1,
                      acceptedQty: 1,
                      rejectedQty: 0,
                      unitPrice: 0,
                    },
                  ])
                }
                className="h-8 rounded-md text-xs"
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add line
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => {
              const received = Number(line.receivedQty) || 0;
              const accepted = Math.min(
                received,
                Math.max(0, Number(line.acceptedQty) || 0),
              );
              const rejected = Math.max(0, received - accepted);
              const convertedBase = accepted * (Number(line.toBaseFactor) || 1);
              const lineAmount = accepted * (Number(line.unitPrice) || 0);
              const itemConvs = line.itemId
                ? (conversionsByItem[line.itemId] ?? [])
                : [];

              return (
                <div
                  key={idx}
                  className="space-y-2 rounded-md border border-border bg-background p-3 text-xs"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
                    <div className="lg:col-span-2">
                      <label className="text-[11px] text-muted-foreground">
                        Item
                      </label>
                      <select
                        value={line.itemId}
                        onChange={(e) =>
                          void handleLineItemChange(idx, e.target.value)
                        }
                        className="h-9 w-full rounded-md border border-input bg-card px-2 text-xs"
                      >
                        <option value="">Select item...</option>
                        {catalog.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} — {item.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] text-muted-foreground">
                        Receipt Unit
                      </label>
                      <select
                        value={line.toBaseFactor}
                        onChange={(e) => {
                          const factor = Number(e.target.value) || 1;
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, toBaseFactor: factor } : r,
                            ),
                          );
                        }}
                        className="h-9 w-full rounded-md border border-input bg-card px-2 text-xs"
                      >
                        <option value={1}>
                          Base ({line.baseUnitSymbol ?? "UNIT"})
                        </option>
                        {itemConvs.map((c, cIdx) => (
                          <option key={c.id ?? cIdx} value={c.toBaseFactor}>
                            {c.fromUnitSymbol ?? "Unit"} (x{c.toBaseFactor})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] text-muted-foreground">
                        Received
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={line.receivedQty}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    receivedQty: val,
                                    acceptedQty: val,
                                    rejectedQty: 0,
                                  }
                                : r,
                            ),
                          );
                        }}
                        className="h-9 font-mono text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-muted-foreground">
                        Accepted
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={line.acceptedQty}
                        onChange={(e) => {
                          const acc = Number(e.target.value) || 0;
                          const rej = Math.max(
                            0,
                            (Number(line.receivedQty) || 0) - acc,
                          );
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? { ...r, acceptedQty: acc, rejectedQty: rej }
                                : r,
                            ),
                          );
                        }}
                        className="h-9 font-mono text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-muted-foreground">
                        Unit Price (GHS)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    unitPrice: Number(e.target.value) || 0,
                                  }
                                : r,
                            ),
                          )
                        }
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono">
                        Rejected:{" "}
                        <strong>
                          {formatTrimmedQuantity(rejected, { allowZero: true })}
                        </strong>
                      </span>
                      <span className="font-mono text-muted-foreground">
                        ={" "}
                        {formatTrimmedQuantity(convertedBase, {
                          allowZero: true,
                        })}{" "}
                        {line.baseUnitSymbol ?? "base units"}
                      </span>
                      <span className="font-mono font-semibold">
                        Line: {formatGhs(lineAmount) || "GHS 0.00"}
                      </span>
                      {line.folioMissing ? (
                        <span className="rounded bg-destructive/15 px-1.5 py-0.5 font-mono text-destructive">
                          FOLIO_MISSING
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAccountingOpenIndex(
                            accountingOpenIndex === idx ? null : idx,
                          )
                        }
                        className="text-primary hover:underline"
                      >
                        Accounting codes
                      </button>
                      {lines.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-7 w-7 text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {rejected > 0 ? (
                    <Input
                      required
                      placeholder="Rejection reason (required when rejected > 0)"
                      value={line.rejectionReason ?? ""}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, rejectionReason: e.target.value }
                              : r,
                          ),
                        )
                      }
                      className="h-8 text-xs"
                    />
                  ) : null}

                  {accountingOpenIndex === idx ? (
                    <div className="grid grid-cols-3 gap-2 border-t border-border pt-2">
                      <Input
                        placeholder="Credit Group"
                        value={line.accounting?.creditGroup ?? ""}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    accounting: {
                                      ...r.accounting,
                                      creditGroup: e.target.value,
                                    },
                                  }
                                : r,
                            ),
                          )
                        }
                        className="h-8 font-mono text-xs"
                      />
                      <Input
                        placeholder="Credit Head"
                        value={line.accounting?.creditHead ?? ""}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    accounting: {
                                      ...r.accounting,
                                      creditHead: e.target.value,
                                    },
                                  }
                                : r,
                            ),
                          )
                        }
                        className="h-8 font-mono text-xs"
                      />
                      <Input
                        placeholder="Credit Item"
                        value={line.accounting?.creditItem ?? ""}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    accounting: {
                                      ...r.accounting,
                                      creditItem: e.target.value,
                                    },
                                  }
                                : r,
                            ),
                          )
                        }
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Step 4: Documents */}
      {step === 4 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Documents &amp; Photos</h2>
              <p className="text-xs text-muted-foreground">
                Tax invoice photo is required. Photos are resized to ~2400 px
                and sent as raw binary.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
              <Upload className="h-3.5 w-3.5" />
              <span>Capture / Add photos</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  setStagedDocs((prev) => [
                    ...prev,
                    ...files.map((file, i) => ({
                      id: `${Date.now()}-${i}-${file.name}`,
                      file,
                      previewUrl: URL.createObjectURL(file),
                      kind: (prev.length === 0
                        ? "TAX_INVOICE"
                        : "DELIVERY_NOTE") as DocumentKind,
                    })),
                  ]);
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stagedDocs.map((doc, idx) => (
              <div
                key={doc.id}
                className="space-y-2 rounded-md border border-border bg-background p-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setViewerDoc(doc);
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="flex h-36 w-full items-center justify-center overflow-hidden rounded-md bg-muted/30"
                >
                  <img
                    src={doc.previewUrl}
                    alt={`Page ${idx + 1}`}
                    className="h-full w-full object-contain"
                  />
                </button>
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={doc.kind}
                    onChange={(e) =>
                      setStagedDocs((prev) =>
                        prev.map((d, i) =>
                          i === idx ? { ...d, kind: e.target.value } : d,
                        ),
                      )
                    }
                    className="h-7 rounded border border-input bg-card px-1.5 text-[11px]"
                  >
                    <option value="TAX_INVOICE">Tax invoice</option>
                    <option value="DELIVERY_NOTE">Delivery note</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setStagedDocs((prev) =>
                        prev.filter((d) => d.id !== doc.id),
                      )
                    }
                    className="h-7 px-2 text-destructive"
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Step 5: Review & sign */}
      {step === 5 ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 text-xs">
          <h2 className="text-sm font-semibold">Review &amp; Sign</h2>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Source</dt>
              <dd className="font-mono font-semibold">{source}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Received From</dt>
              <dd className="font-semibold">{receivedFrom}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Invoice</dt>
              <dd className="font-mono">
                {invoiceNumber || "—"} ({formatGhs(totalNum) || "GHS 0.00"})
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Estimated Cost Total (Estimate)
              </dt>
              <dd className="font-mono font-semibold">
                {formatGhs(estimatedTotal) || "GHS 0.00"}
              </dd>
            </div>
          </dl>

          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-muted-foreground">Recorder</p>
            <p className="font-semibold text-foreground">
              {recorderName}
              {recorderRank ? ` (${recorderRank})` : ""}
            </p>
          </div>

          <Button
            type="button"
            disabled={busy}
            onClick={() => void handleSignAndSubmit()}
            className="rounded-md bg-primary text-xs text-primary-foreground"
          >
            {busy ? "Submitting..." : "Sign and submit for verification"}
          </Button>
        </section>
      ) : null}

      {/* Step 6: Success */}
      {step === 6 ? (
        <section className="space-y-3 rounded-md border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
          <h2 className="text-base font-bold">
            Sent to the Senior Storekeeper for verification
          </h2>
          {submittedSrv?.srvNumber ? (
            <p className="font-mono text-xs text-muted-foreground">
              SRV Number: <strong>{submittedSrv.srvNumber}</strong>
            </p>
          ) : null}
          <Link
            to="/storekeeper/receipts"
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground"
          >
            View Receipts
          </Link>
        </section>
      ) : null}

      {/* Footer Nav */}
      {step < 5 ? (
        <div className="flex justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={step === 0 || busy}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Previous
          </Button>
          <Button type="button" disabled={busy} onClick={() => void goNext()}>
            {busy ? "Saving..." : "Continue"}
          </Button>
        </div>
      ) : null}

      {/* Document Viewer Modal (zoom + rotate) */}
      {viewerDoc ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
        >
          <div className="mb-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            >
              Zoom +
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            >
              Zoom -
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRotation((r) => (r + 90) % 360)}
            >
              Rotate
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setViewerDoc(null)}
            >
              Close
            </Button>
          </div>
          <div className="max-h-[75vh] max-w-4xl overflow-auto rounded bg-white p-3">
            <img
              src={viewerDoc.previewUrl}
              alt="Document preview"
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: "center center",
              }}
              className="max-h-[65vh] transition-transform"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
