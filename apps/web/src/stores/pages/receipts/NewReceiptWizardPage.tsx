/**
 * @file NewReceiptWizardPage.tsx
 * @description Quantities-only Stock Intake Wizard with draft autosave, new-article ledger selector, and photo checklist.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, ChevronDown, Trash2 } from "lucide-react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import { formatTrimmedQuantity } from "@/stores/components/ledger/ledger.format";

import {
  fetchItemConversions,
  searchStoreItems,
} from "../../api/stores.stock.api";
import type { ItemConversion, StoreItem } from "../../types/stock.types";

import {
  createSrvDraft,
  fetchSrvDetail,
  submitSrvForVerification,
} from "../../api/stores.srv.api";
import {
  deleteSrvPhoto,
  replaceSrvLines,
  updateSrvHeader,
  uploadSrvPhoto,
} from "../../api/stores.siv.api";
import { buildCreateSrvPayload } from "../../types/srv.types";

import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { LedgerBookType } from "../../types/ledger-book.types";
import type {
  IntakePhotoKind,
  SrvDetail,
  SrvLineInput,
  SrvSource,
} from "../../types/srv.types";

type StepId =
  | "SOURCE"
  | "HEADER"
  | "INVOICE"
  | "LINES"
  | "PHOTOS"
  | "REVIEW"
  | "SUCCESS";

interface UnitOption {
  unitId: string;
  symbol: string;
  toBaseFactor: number;
  isBase?: boolean;
}

const ALL_STEPS: { id: StepId; label: string }[] = [
  { id: "SOURCE", label: "1. Source" },
  { id: "HEADER", label: "2. Header" },
  { id: "INVOICE", label: "3. Invoice" },
  { id: "LINES", label: "4. Lines" },
  { id: "PHOTOS", label: "5. Photos" },
  { id: "REVIEW", label: "6. Review & Sign" },
];

const SOURCE_OPTIONS: { value: SrvSource; label: string; hint: string }[] = [
  {
    value: "CONTRACT_DELIVERY",
    label: "Supplier delivery",
    hint: "Goods delivered by a supplier (requires R.V. no., contract & tax invoice photos).",
  },
  {
    value: "DONATION",
    label: "Donation",
    hint: "Donated stock received into store.",
  },
  {
    value: "RETURN",
    label: "Return",
    hint: "Unused items returned against an earlier issue voucher.",
  },
  {
    value: "TRANSFER_IN",
    label: "Transfer in",
    hint: "Stock transferred from another station or store.",
  },
  {
    value: "OTHER",
    label: "Other",
    hint: "Other authorized stock intake.",
  },
  {
    value: "OPENING_BALANCE",
    label: "Opening balance",
    hint: "Initial stock count recorded by Stock Control.",
  },
];

const PHOTO_KINDS: { kind: IntakePhotoKind; label: string }[] = [
  { kind: "CONTRACT", label: "Contract pages" },
  { kind: "TAX_INVOICE", label: "Tax invoice" },
  { kind: "DELIVERY_NOTE", label: "Delivery note" },
  { kind: "DONATION_LETTER", label: "Donation letter" },
  { kind: "ITEM_PHOTO", label: "Item pictures" },
  { kind: "OTHER", label: "Other" },
];

const LEDGER_TYPES: LedgerBookType[] = [
  "IT",
  "PRINTING",
  "STATIONERY",
  "GENERAL",
];

interface DraftLineRow extends SrvLineInput {
  itemCode: string;
  itemName: string;
  receiptUnitSymbol: string;
  baseUnitSymbol: string;
  conversionFactor: number;
  hasActiveLedgerPage: boolean;
  existingLedgerType?: LedgerBookType | null;
  showAccounting?: boolean;
}

export function NewReceiptWizardPage() {
  const [searchParams] = useSearchParams();
  const draftIdParam = searchParams.get("draft");
  const initialSourceParam = searchParams.get("source") as SrvSource | null;

  const [conversionsByItemId, setConversionsByItemId] = useState<
    Record<string, UnitOption[]>
  >({});
  const conversionsRef = useRef(conversionsByItemId);
  conversionsRef.current = conversionsByItemId;

  const [loadingConversionsFor, setLoadingConversionsFor] = useState<
    Record<string, boolean>
  >({});

  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;

  const [step, setStep] = useState<StepId>(
    initialSourceParam ? "HEADER" : "SOURCE",
  );
  const [srvId, setSrvId] = useState<string | null>(draftIdParam);
  const [draft, setDraft] = useState<SrvDetail | null>(null);

  // Header & Invoice fields (quantities-only, no monetary inputs)
  const [source, setSource] = useState<SrvSource>(
    initialSourceParam ?? "CONTRACT_DELIVERY",
  );
  const [receivedFrom, setReceivedFrom] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierTin, setSupplierTin] = useState("");
  const [receiptVoucherNumber, setReceiptVoucherNumber] = useState("");
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState("");
  const [onAccountOf, setOnAccountOf] = useState("");
  const [returnVoucherRef, setReturnVoucherRef] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [remarks, setRemarks] = useState("");

  // Lines
  const [lines, setLines] = useState<DraftLineRow[]>([]);

  // Catalog search
  const [itemQuery, setItemQuery] = useState("");
  const [itemResults, setItemResults] = useState<StoreItem[]>([]);
  const [searchingItems, setSearchingItems] = useState(false);

  // Photos
  const [selectedPhotoKind, setSelectedPhotoKind] =
    useState<IntakePhotoKind>("TAX_INVOICE");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSrv, setSubmittedSrv] = useState<SrvDetail | null>(null);

  const loadItemConversions = useCallback(
    async (itemId: string, baseUnit: UnitOption): Promise<UnitOption[]> => {
      const cached = conversionsRef.current[itemId];
      if (cached && cached.length > 0) return cached;

      setLoadingConversionsFor((prev) => ({ ...prev, [itemId]: true }));
      try {
        const rawConversions: ItemConversion[] =
          await fetchItemConversions(itemId);
        const options: UnitOption[] = baseUnit.unitId ? [baseUnit] : [];

        for (const conv of rawConversions) {
          const rec = conv as unknown as Record<string, unknown>;
          const fromUnitObj =
            rec.fromUnit && typeof rec.fromUnit === "object"
              ? (rec.fromUnit as Record<string, unknown>)
              : undefined;
          const unitId =
            conv.fromUnitId ||
            (typeof fromUnitObj?.id === "string" ? fromUnitObj.id : "");
          if (!unitId || unitId === baseUnit.unitId) continue;

          const symbol =
            (typeof rec.fromUnitSymbol === "string" && rec.fromUnitSymbol) ||
            (typeof fromUnitObj?.symbol === "string" && fromUnitObj.symbol) ||
            (typeof fromUnitObj?.code === "string" && fromUnitObj.code) ||
            unitId;
          const factor =
            typeof conv.toBaseFactor === "number" && conv.toBaseFactor > 0
              ? conv.toBaseFactor
              : 1;

          if (!options.some((o) => o.unitId === unitId)) {
            options.push({ unitId, symbol, toBaseFactor: factor });
          }
        }

        const resolved = options.length > 0 ? options : [baseUnit];
        setConversionsByItemId((prev) => ({ ...prev, [itemId]: resolved }));
        return resolved;
      } catch {
        const fallback = [baseUnit];
        setConversionsByItemId((prev) => ({ ...prev, [itemId]: fallback }));
        return fallback;
      } finally {
        setLoadingConversionsFor((prev) => ({ ...prev, [itemId]: false }));
      }
    },
    [],
  );

  // Resume existing draft when ?draft=<id> is provided and preload conversions
  useEffect(() => {
    if (!draftIdParam) return;
    void fetchSrvDetail(draftIdParam)
      .then((res) => {
        setDraft(res);
        setSrvId(res.id);
        setSource(res.source);
        setReceivedFrom(res.receivedFrom ?? "");
        setSupplierPhone(res.supplierPhone ?? "");
        setSupplierEmail(res.supplierEmail ?? "");
        setSupplierTin(res.supplierTin ?? "");
        setReceiptVoucherNumber(res.receiptVoucherNumber ?? "");
        setDeliveryNoteNumber(res.deliveryNoteNumber ?? "");
        setOnAccountOf(res.onAccountOf ?? "");
        setReturnVoucherRef(res.returnVoucherRef ?? "");
        setInvoiceNumber(res.invoiceNumber ?? "");
        setInvoiceDate(res.invoiceDate ? res.invoiceDate.slice(0, 10) : "");
        setRemarks(res.remarks ?? "");

        const mappedLines: DraftLineRow[] = res.lines.map((l) => {
          const rec = l as unknown as Record<string, unknown>;
          const baseUnitId =
            (typeof rec.baseUnitId === "string" && rec.baseUnitId) ||
            l.unitId ||
            l.receiptUnitId ||
            "";
          return {
            itemId: l.itemId,
            itemCode: l.itemCode ?? "",
            itemName: l.itemName ?? "",
            receiptUnitId: l.receiptUnitId ?? (baseUnitId || undefined),
            receiptUnitSymbol: l.receiptUnitSymbol ?? l.unitSymbol ?? "UNIT",
            baseUnitSymbol:
              l.baseUnitSymbol ?? l.receiptUnitSymbol ?? l.unitSymbol ?? "UNIT",
            conversionFactor: l.conversionFactor ?? l.toBaseFactor ?? 1,
            receivedQty: l.receivedQty,
            acceptedQty: l.acceptedQty,
            rejectedQty: l.rejectedQty ?? 0,
            rejectionReason: l.rejectionReason ?? "",
            batchNumber: l.batchNumber ?? "",
            expiryDate: l.expiryDate ?? "",
            creditGroup: l.creditGroup ?? "",
            creditHead: l.creditHead ?? "",
            creditItem: l.creditItem ?? "",
            hasActiveLedgerPage: l.hasActiveLedgerPage ?? false,
            existingLedgerType: l.existingLedgerType ?? null,
            targetLedgerType: l.targetLedgerType ?? null,
          };
        });

        setLines(mappedLines);

        const uniqueItems = new Map<string, UnitOption>();
        for (const row of mappedLines) {
          if (!row.itemId || uniqueItems.has(row.itemId)) continue;
          const baseUnitId = row.receiptUnitId ?? "";
          if (!baseUnitId) continue;
          uniqueItems.set(row.itemId, {
            unitId: baseUnitId,
            symbol: row.baseUnitSymbol || row.receiptUnitSymbol || "UNIT",
            toBaseFactor: 1,
            isBase: true,
          });
        }

        for (const [itemId, baseUnit] of uniqueItems) {
          void loadItemConversions(itemId, baseUnit);
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load draft.");
      });
  }, [draftIdParam, loadItemConversions]);

  const visibleSteps = useMemo(() => {
    if (source === "OPENING_BALANCE") {
      return ALL_STEPS.filter((s) => s.id !== "INVOICE");
    }
    return ALL_STEPS;
  }, [source]);

  const hasContractPhoto = useMemo(
    () => (draft?.photos ?? []).some((p) => p.kind === "CONTRACT"),
    [draft],
  );
  const hasTaxInvoicePhoto = useMemo(
    () => (draft?.photos ?? []).some((p) => p.kind === "TAX_INVOICE"),
    [draft],
  );

  const autosaveHeader = async (): Promise<string | null> => {
    const trimmedReceivedFrom = receivedFrom.trim() || undefined;
    const deliveryNote = deliveryNoteNumber.trim() || undefined;
    const onAccount = onAccountOf.trim() || undefined;
    const returnRef =
      source === "RETURN" ? returnVoucherRef.trim() || undefined : undefined;
    const invNumber =
      source === "OPENING_BALANCE"
        ? undefined
        : invoiceNumber.trim() || undefined;
    const invDate =
      source === "OPENING_BALANCE" ? undefined : invoiceDate || undefined;

    if (!srvId) {
      const payload = buildCreateSrvPayload({
        entrySource: source,
        receiptDate: draft?.receiptDate?.slice(0, 10),
        receivedFrom: trimmedReceivedFrom,
        supplierPhone: supplierPhone.trim() || undefined,
        supplierEmail: supplierEmail.trim() || undefined,
        supplierTin: supplierTin.trim() || undefined,
        receiptVoucherNumber: receiptVoucherNumber.trim() || undefined,
        deliveryNoteNumber: deliveryNote,
        onAccountOf: onAccount,
        returnVoucherRef: returnRef,
        invoiceNumber: invNumber,
        invoiceDate: invDate,
        remarks: remarks.trim() || undefined,
      });
      const created = await createSrvDraft({
        ...payload,
        source: payload.entrySource,
        receivedFrom: payload.receivedFrom ?? "",
        onAccountOf: payload.onAccountOf ?? "",
      });
      setSrvId(created.id);
      setDraft(created);
      return created.id;
    }

    const updated = await updateSrvHeader(srvId, {
      source,
      receivedFrom: receivedFrom.trim(),
      supplierPhone: supplierPhone.trim() || null,
      supplierEmail: supplierEmail.trim() || null,
      supplierTin: supplierTin.trim() || null,
      receiptVoucherNumber: receiptVoucherNumber.trim() || null,
      deliveryNoteNumber: deliveryNote ?? null,
      onAccountOf: onAccount ?? null,
      returnVoucherRef: returnRef ?? null,
      invoiceNumber: invNumber ?? null,
      invoiceDate: invDate ?? null,
      remarks: remarks.trim() || null,
    });
    setDraft(updated);
    return updated.id;
  };

  const handleSearchItems = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSearchingItems(true);
    try {
      const items = await searchStoreItems(itemQuery.trim() || undefined);
      setItemResults(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load items.");
    } finally {
      setSearchingItems(false);
    }
  };

  const handleAddLine = async (item: StoreItem) => {
    const raw = item as unknown as Record<string, unknown>;
    const baseUnitObj =
      raw.baseUnit && typeof raw.baseUnit === "object"
        ? (raw.baseUnit as Record<string, unknown>)
        : undefined;
    const baseUnitId =
      (typeof raw.baseUnitId === "string" && raw.baseUnitId) ||
      (typeof baseUnitObj?.id === "string" && baseUnitObj.id) ||
      "";
    const baseUnitSymbol =
      (typeof raw.baseUnitSymbol === "string" && raw.baseUnitSymbol) ||
      (typeof baseUnitObj?.symbol === "string" && baseUnitObj.symbol) ||
      (typeof raw.unitSymbol === "string" && raw.unitSymbol) ||
      "UNIT";

    const baseUnit: UnitOption = {
      unitId: baseUnitId,
      symbol: baseUnitSymbol,
      toBaseFactor: 1,
      isBase: true,
    };

    setLines((prev) => [
      ...prev,
      {
        itemId: item.id,
        receiptUnitId: baseUnitId || undefined,
        itemCode: String(raw.code ?? raw.itemCode ?? ""),
        itemName: String(raw.name ?? raw.itemName ?? "Store item"),
        receiptUnitSymbol: baseUnitSymbol,
        baseUnitSymbol,
        conversionFactor: 1,
        receivedQty: 1,
        acceptedQty: 1,
        rejectedQty: 0,
        rejectionReason: "",
        batchNumber: "",
        expiryDate: "",
        creditGroup: "",
        creditHead: "",
        creditItem: "",
        hasActiveLedgerPage: Boolean(raw.hasActiveLedgerPage),
        existingLedgerType:
          (raw.existingLedgerType as LedgerBookType | null) ?? null,
        targetLedgerType:
          (raw.existingLedgerType as LedgerBookType | null) ?? null,
      },
    ]);

    if (item.id && baseUnitId) {
      void loadItemConversions(item.id, baseUnit);
    }
  };

  const handleLineUnitChange = (lineIndex: number, unitId: string) => {
    setLines((prev) =>
      prev.map((row, i) => {
        if (i !== lineIndex) return row;
        const options = conversionsByItemId[row.itemId] ?? [];
        const chosen = options.find((opt) => opt.unitId === unitId);
        if (!chosen) return row;
        return {
          ...row,
          receiptUnitId: chosen.unitId,
          receiptUnitSymbol: chosen.symbol,
          conversionFactor: chosen.toBaseFactor,
        };
      }),
    );
  };

  const handleHeaderNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!receivedFrom.trim()) {
      setError("Received from (supplier or donor name) is required.");
      return;
    }
    if (source === "CONTRACT_DELIVERY" && !receiptVoucherNumber.trim()) {
      setError("R.V. number is required for supplier deliveries.");
      return;
    }
    setBusy(true);
    try {
      await autosaveHeader();
      setStep(source === "OPENING_BALANCE" ? "LINES" : "INVOICE");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save header.");
    } finally {
      setBusy(false);
    }
  };

  const handleInvoiceNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await autosaveHeader();
      setStep("LINES");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save invoice reference.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLinesNext = async () => {
    setError(null);
    if (lines.length === 0) {
      setError("Add at least one item line before continuing.");
      return;
    }
    for (const line of lines) {
      if (!line.receiptUnitId?.trim()) {
        setError(`Select a valid receipt unit for ${line.itemName}.`);
        return;
      }
      if ((line.rejectedQty ?? 0) > 0 && !line.rejectionReason?.trim()) {
        setError(`Enter a rejection reason for ${line.itemName}.`);
        return;
      }
      if (!line.hasActiveLedgerPage && !line.targetLedgerType) {
        setError(
          `Select a Ledger (IT, Printing, Stationery, or General) for new article ${line.itemName}.`,
        );
        return;
      }
    }

    setBusy(true);
    try {
      const id = srvId ?? (await autosaveHeader());
      if (!id) return;
      const updated = await replaceSrvLines(
        id,
        lines.map((l) => ({
          itemId: l.itemId,
          receiptUnitId: l.receiptUnitId,
          receivedQty: l.receivedQty,
          acceptedQty: l.acceptedQty,
          rejectedQty: l.rejectedQty ?? 0,
          rejectionReason: (l.rejectedQty ?? 0) > 0 ? l.rejectionReason : null,
          batchNumber: l.batchNumber || null,
          expiryDate: l.expiryDate || null,
          creditGroup: l.creditGroup || null,
          creditHead: l.creditHead || null,
          creditItem: l.creditItem || null,
          targetLedgerType: l.hasActiveLedgerPage
            ? null
            : (l.targetLedgerType ?? null),
        })),
      );
      setDraft(updated);
      setStep("PHOTOS");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save lines.");
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const id = srvId ?? (await autosaveHeader());
      if (!id) return;
      const nextPage =
        (draft?.photos ?? []).filter((p) => p.kind === selectedPhotoKind)
          .length + 1;
      await uploadSrvPhoto(
        id,
        file,
        file.type || "image/jpeg",
        selectedPhotoKind,
        nextPage,
      );
      const refreshed = await fetchSrvDetail(id);
      setDraft(refreshed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async (docId: string) => {
    if (!srvId) return;
    try {
      await deleteSrvPhoto(srvId, docId);
      setDraft(await fetchSrvDetail(srvId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not remove photo.");
    }
  };

  const handlePhotosNext = () => {
    setError(null);
    if (
      source === "CONTRACT_DELIVERY" &&
      (!hasContractPhoto || !hasTaxInvoicePhoto)
    ) {
      setError(
        "Supplier deliveries require at least one Contract photo and one Tax invoice photo.",
      );
      return;
    }
    setStep("REVIEW");
  };

  const handleSignAndSubmit = async () => {
    if (!srvId) return;
    setBusy(true);
    setError(null);
    try {
      const submitted = await submitSrvForVerification(srvId);
      setSubmittedSrv(submitted);
      setStep("SUCCESS");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to submit receipt.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (step === "SUCCESS") {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-md border border-border bg-card p-6 text-center shadow-xs">
        <CheckCircle2
          aria-hidden="true"
          className="mx-auto h-10 w-10 text-primary"
        />
        <h1 className="text-lg font-bold text-foreground">
          Sent to the Senior Storekeeper for verification
        </h1>
        {submittedSrv?.srvNumber ? (
          <p className="font-mono text-sm font-semibold text-foreground">
            {submittedSrv.srvNumber}
          </p>
        ) : null}
        <div className="flex justify-center gap-3 pt-2">
          <Link
            to="/storekeeper/receipts"
            className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Back to Receipts
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Stepper */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-3">
        {visibleSteps.map((s) => (
          <span
            key={s.id}
            className={
              step === s.id
                ? "rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                : "rounded-md px-3 py-1.5 text-xs text-muted-foreground"
            }
          >
            {s.label}
          </span>
        ))}
        {srvId ? (
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">
            Draft autosaved
          </span>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* STEP 1: SOURCE */}
      {step === "SOURCE" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h1 className="text-base font-bold text-foreground">
            Select Stock Intake Source
          </h1>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SOURCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSource(opt.value)}
                className={`rounded-md border p-4 text-left transition-colors ${
                  source === opt.value
                    ? "border-primary bg-primary/5"
                    : "border-border bg-background hover:bg-muted/50"
                }`}
              >
                <p className="text-xs font-semibold text-foreground">
                  {opt.label}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {opt.hint}
                </p>
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              onClick={() => setStep("HEADER")}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {/* STEP 2: HEADER */}
      {step === "HEADER" ? (
        <form
          onSubmit={(e) => void handleHeaderNext(e)}
          className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs"
        >
          <h1 className="text-base font-bold text-foreground">
            Receipt Header ({source.replace("_", " ")})
          </h1>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <label className="font-medium">
                Received from (Supplier / Donor name) *
              </label>
              <Input
                required
                value={receivedFrom}
                onChange={(e) => setReceivedFrom(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">
                R.V. number{" "}
                {source === "CONTRACT_DELIVERY" ? "*" : "(optional)"}
              </label>
              <Input
                required={source === "CONTRACT_DELIVERY"}
                value={receiptVoucherNumber}
                onChange={(e) => setReceiptVoucherNumber(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Supplier phone</label>
              <Input
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Supplier email</label>
              <Input
                type="email"
                value={supplierEmail}
                onChange={(e) => setSupplierEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">TIN</label>
              <Input
                value={supplierTin}
                onChange={(e) => setSupplierTin(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Delivery note number</label>
              <Input
                value={deliveryNoteNumber}
                onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">On account of</label>
              <Input
                value={onAccountOf}
                onChange={(e) => setOnAccountOf(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            {source === "RETURN" ? (
              <div className="space-y-1 text-xs">
                <label className="font-medium">
                  Voucher number returned against
                </label>
                <Input
                  value={returnVoucherRef}
                  onChange={(e) => setReturnVoucherRef(e.target.value)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            ) : null}
          </div>

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep("SOURCE")}
            >
              Back
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              {busy ? "Saving..." : "Save & Continue"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 3: INVOICE (REFERENCE ONLY — NO MONEY FIELDS) */}
      {step === "INVOICE" ? (
        <form
          onSubmit={(e) => void handleInvoiceNext(e)}
          className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs"
        >
          <div>
            <h1 className="text-base font-bold text-foreground">
              Invoice Reference
            </h1>
            <p className="text-xs text-muted-foreground">
              Reference details only — ledger accounting is quantities-only.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <label className="font-medium">Invoice number</label>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-medium">Invoice date</label>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep("HEADER")}
            >
              Back
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              {busy ? "Saving..." : "Save & Continue"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* STEP 4: LINES (QUANTITIES + UNIT CONVERSION + NEW-ARTICLE LEDGER SELECTOR) */}
      {step === "LINES" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-foreground">
                Received Quantities
              </h1>
              <p className="text-xs text-muted-foreground">
                Specify receipt quantities and assign a ledger book for any
                article without an active page.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSearchItems(e)}
            className="flex gap-2"
          >
            <Input
              placeholder="Search item code or name to add..."
              value={itemQuery}
              onChange={(e) => setItemQuery(e.target.value)}
              className="h-9 text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={searchingItems}
            >
              {searchingItems ? "Searching..." : "Find items"}
            </Button>
          </form>

          {itemResults.length > 0 ? (
            <div className="divide-y divide-border rounded-md border border-border bg-background">
              {itemResults.map((item) => {
                const raw = item as unknown as Record<string, unknown>;
                const code = String(raw.code ?? raw.itemCode ?? "");
                const name = String(raw.name ?? raw.itemName ?? "Store item");
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold">{code}</span>{" "}
                      <span>{name}</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => void handleAddLine(item)}
                    >
                      Add line
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-3">
            {lines.map((line, idx) => {
              const convertedQty =
                line.acceptedQty * (line.conversionFactor || 1);
              const unitOptions = conversionsByItemId[line.itemId] ?? [
                {
                  unitId: line.receiptUnitId ?? "",
                  symbol: line.receiptUnitSymbol || "UNIT",
                  toBaseFactor: line.conversionFactor || 1,
                },
              ];

              return (
                <div
                  key={`${line.itemId}-${idx}`}
                  className="space-y-3 rounded-md border border-border bg-background p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">
                      <span className="font-mono">{line.itemCode}</span>{" "}
                      {line.itemName}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="h-7 text-xs text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                    <div className="space-y-1">
                      <label className="text-muted-foreground">
                        Receipt unit
                      </label>
                      <select
                        value={line.receiptUnitId ?? ""}
                        disabled={Boolean(loadingConversionsFor[line.itemId])}
                        onFocus={() => {
                          if (
                            line.itemId &&
                            line.receiptUnitId &&
                            !conversionsByItemId[line.itemId]
                          ) {
                            void loadItemConversions(line.itemId, {
                              unitId: line.receiptUnitId,
                              symbol:
                                line.baseUnitSymbol ||
                                line.receiptUnitSymbol ||
                                "UNIT",
                              toBaseFactor: 1,
                              isBase: true,
                            });
                          }
                        }}
                        onChange={(e) =>
                          handleLineUnitChange(idx, e.target.value)
                        }
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 font-mono text-xs"
                      >
                        {unitOptions.map((opt) => (
                          <option
                            key={opt.unitId || opt.symbol}
                            value={opt.unitId}
                          >
                            {opt.symbol}
                            {opt.toBaseFactor !== 1
                              ? ` (×${opt.toBaseFactor})`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-muted-foreground">
                        Received ({line.receiptUnitSymbol})
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={line.receivedQty}
                        onChange={(e) => {
                          const receivedQty = Number(e.target.value) || 0;
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    receivedQty,
                                    acceptedQty: receivedQty,
                                    rejectedQty: 0,
                                  }
                                : row,
                            ),
                          );
                        }}
                        className="h-9 font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-muted-foreground">
                        Accepted ({line.receiptUnitSymbol})
                      </label>
                      <Input
                        type="number"
                        min="0"
                        max={line.receivedQty}
                        step="any"
                        value={line.acceptedQty}
                        onChange={(e) => {
                          const acceptedQty = Number(e.target.value) || 0;
                          const rejectedQty = Math.max(
                            0,
                            line.receivedQty - acceptedQty,
                          );
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, acceptedQty, rejectedQty }
                                : row,
                            ),
                          );
                        }}
                        className="h-9 font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-muted-foreground">Rejected</label>
                      <Input
                        readOnly
                        value={line.rejectedQty}
                        className="h-9 bg-muted/50 font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-muted-foreground">
                        Ledger quantity
                      </label>
                      <div className="flex h-9 items-center rounded-md border border-border bg-muted/50 px-3 font-mono font-semibold text-foreground">
                        ={" "}
                        {formatTrimmedQuantity(convertedQty, {
                          allowZero: true,
                        })}{" "}
                        {line.baseUnitSymbol}
                      </div>
                    </div>
                  </div>

                  {(line.rejectedQty ?? 0) > 0 ? (
                    <div className="space-y-1">
                      <label className="font-medium text-destructive">
                        Rejection reason *
                      </label>
                      <Input
                        required
                        placeholder="Why were items rejected?"
                        value={line.rejectionReason ?? ""}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, rejectionReason: e.target.value }
                                : row,
                            ),
                          )
                        }
                        className="h-9 text-xs"
                      />
                    </div>
                  ) : null}

                  {/* Required Ledger selector when article has no page yet */}
                  {!line.hasActiveLedgerPage ? (
                    <div className="space-y-1.5 rounded-md border border-border bg-muted/50 p-3">
                      <label className="font-semibold text-foreground">
                        Ledger (required for new article) *
                      </label>
                      <select
                        required
                        value={line.targetLedgerType ?? ""}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    targetLedgerType:
                                      (e.target.value as LedgerBookType) ||
                                      null,
                                  }
                                : row,
                            ),
                          )
                        }
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs sm:w-64"
                      >
                        <option value="">Select ledger book...</option>
                        {LEDGER_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        This is where the article&apos;s first ledger page will
                        be opened when posted.
                      </p>
                    </div>
                  ) : null}

                  {/* Collapsed Credit-to accounting codes */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setLines((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, showAccounting: !row.showAccounting }
                              : row,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                      Credit-to codes (optional)
                    </button>
                    {line.showAccounting ? (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        <Input
                          placeholder="Group"
                          value={line.creditGroup ?? ""}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, creditGroup: e.target.value }
                                  : row,
                              ),
                            )
                          }
                          className="h-8 font-mono text-xs"
                        />
                        <Input
                          placeholder="Head"
                          value={line.creditHead ?? ""}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, creditHead: e.target.value }
                                  : row,
                              ),
                            )
                          }
                          className="h-8 font-mono text-xs"
                        />
                        <Input
                          placeholder="Item"
                          value={line.creditItem ?? ""}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, creditItem: e.target.value }
                                  : row,
                              ),
                            )
                          }
                          className="h-8 font-mono text-xs"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setStep(source === "OPENING_BALANCE" ? "HEADER" : "INVOICE")
              }
            >
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleLinesNext()}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              {busy ? "Saving..." : "Save & Continue"}
            </Button>
          </div>
        </section>
      ) : null}

      {/* STEP 5: PHOTOS + CHECKLIST */}
      {step === "PHOTOS" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h1 className="text-base font-bold text-foreground">
            Supporting Photographs
          </h1>

          {source === "CONTRACT_DELIVERY" ? (
            <div className="space-y-1.5 rounded-md border border-border bg-muted/50 p-3 text-xs">
              <p className="font-semibold text-foreground">
                Supplier delivery photo checklist
              </p>
              <div className="flex flex-wrap gap-3">
                <StatusPill
                  label={
                    hasContractPhoto
                      ? "Contract page attached"
                      : "Contract page required"
                  }
                  tone={hasContractPhoto ? "success" : "destructive"}
                />
                <StatusPill
                  label={
                    hasTaxInvoicePhoto
                      ? "Tax invoice attached"
                      : "Tax invoice required"
                  }
                  tone={hasTaxInvoicePhoto ? "success" : "destructive"}
                />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Document photo kind"
              value={selectedPhotoKind}
              onChange={(e) =>
                setSelectedPhotoKind(e.target.value as IntakePhotoKind)
              }
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              {PHOTO_KINDS.map((pk) => (
                <option key={pk.kind} value={pk.kind}>
                  {pk.label}
                </option>
              ))}
            </select>

            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              <Camera aria-hidden="true" className="h-3.5 w-3.5" />
              <span>
                {uploadingPhoto ? "Uploading..." : "Take or upload photo"}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploadingPhoto}
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(draft?.photos ?? []).map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-md border border-border bg-background"
              >
                <AuthenticatedImage
                  src={photo.url}
                  alt={photo.kind}
                  className="h-32 w-full object-cover"
                />
                <div className="flex items-center justify-between px-2 py-1.5 text-[11px]">
                  <span className="truncate font-mono">{photo.kind}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemovePhoto(photo.id)}
                    className="text-destructive hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep("LINES")}
            >
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePhotosNext}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              Continue to Review
            </Button>
          </div>
        </section>
      ) : null}

      {/* STEP 6: REVIEW & SIGN */}
      {step === "REVIEW" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h1 className="text-base font-bold text-foreground">
            Review &amp; Sign
          </h1>

          <dl className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background p-4 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Source</dt>
              <dd className="font-semibold">{source}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Received From</dt>
              <dd className="font-semibold">{receivedFrom}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Recorder</dt>
              <dd className="font-semibold">
                {user?.fullName ?? "Storekeeper"}
                {user?.rank ? ` (${user.rank})` : ""}
              </dd>
            </div>
          </dl>

          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep("PHOTOS")}
            >
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleSignAndSubmit()}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              {busy ? "Signing..." : "Sign and submit for verification"}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
