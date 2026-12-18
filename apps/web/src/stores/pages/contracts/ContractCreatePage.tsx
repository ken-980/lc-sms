/**
 * @file ContractCreatePage.tsx
 * @description Senior Storekeeper contract creation page with header, lines, and award-letter photo upload.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Trash2, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatGhs } from "@/stores/components/ledger/ledger.format";
import {
  createContract,
  searchStoreItems,
  uploadContractDocumentPhoto,
} from "../../api/stores.stock.api";
import type { DocumentKind, StoreItem } from "../../types/stock.types";

interface DraftContractLine {
  itemId: string;
  itemQuery: string;
  orderedQuantity: string;
  unitPrice: string;
}

interface StagedContractPhoto {
  id: string;
  file: File;
  previewUrl: string;
  kind: DocumentKind;
  description: string;
}

/**
 * Renders `/storekeeper/contracts/new` for creating a supply contract and uploading award-letter photos.
 */
export function ContractCreatePage() {
  const navigate = useNavigate();

  const [contractNumber, setContractNumber] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [awardDate, setAwardDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");

  const [catalog, setCatalog] = useState<StoreItem[]>([]);
  const [lines, setLines] = useState<DraftContractLine[]>([
    { itemId: "", itemQuery: "", orderedQuantity: "1", unitPrice: "0" },
  ]);

  const [stagedPhotos, setStagedPhotos] = useState<StagedContractPhoto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void searchStoreItems()
      .then((items) => {
        if (active) setCatalog(items);
      })
      .catch(() => {
        // Non-blocking: user can still type or retry search
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      stagedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [stagedPhotos]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { itemId: "", itemQuery: "", orderedQuantity: "1", unitPrice: "0" },
    ]);
  };

  const removeLine = (index: number) => {
    setLines((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index),
    );
  };

  const updateLine = (index: number, patch: Partial<DraftContractLine>) => {
    setLines((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  const handlePhotoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const next: StagedContractPhoto[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      previewUrl: URL.createObjectURL(file),
      kind: "AWARD_LETTER",
      description: "",
    }));
    setStagedPhotos((prev) => [...prev, ...next]);
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stagedPhotos.length) return;
    setStagedPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removePhoto = (id: string) => {
    setStagedPhotos((prev) => {
      const victim = prev.find((p) => p.id === id);
      if (victim) URL.revokeObjectURL(victim.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const estimatedTotal = lines.reduce((sum, row) => {
    const qty = Number(row.orderedQuantity) || 0;
    const price = Number(row.unitPrice) || 0;
    return sum + qty * price;
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusNote(null);

    const normalizedLines = lines
      .map((row) => ({
        itemId: row.itemId.trim(),
        orderedQuantity: Number(row.orderedQuantity),
        unitPrice: Number(row.unitPrice),
      }))
      .filter(
        (row) =>
          row.itemId.length > 0 &&
          Number.isFinite(row.orderedQuantity) &&
          row.orderedQuantity > 0 &&
          Number.isFinite(row.unitPrice) &&
          row.unitPrice >= 0,
      );

    if (!contractNumber.trim() || !supplierName.trim()) {
      setError("Contract number and supplier name are required.");
      return;
    }
    if (normalizedLines.length === 0) {
      setError(
        "Add at least one valid contract line with an item and quantity.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createContract({
        contractNumber: contractNumber.trim(),
        supplierName: supplierName.trim(),
        ...(awardDate ? { awardDate } : {}),
        ...(expiryDate ? { expiryDate } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        lines: normalizedLines,
      });

      for (let i = 0; i < stagedPhotos.length; i += 1) {
        const photo = stagedPhotos[i];
        setStatusNote(
          `Uploading contract photo ${i + 1} of ${stagedPhotos.length}...`,
        );
        await uploadContractDocumentPhoto(created.id, photo.file, {
          kind: photo.kind,
          page: i + 1,
          ...(photo.description.trim()
            ? { description: photo.description.trim() }
            : {}),
        });
      }

      navigate(`/storekeeper/contracts/${encodeURIComponent(created.id)}`, {
        replace: true,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not create contract.",
      );
    } finally {
      setSubmitting(false);
      setStatusNote(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <Link
            to="/storekeeper/contracts"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Back to Contracts
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            New Contract
          </h1>
          <p className="text-xs text-muted-foreground">
            Register a supply contract, schedule item lines, and attach
            award-letter photos.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {statusNote ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-border bg-muted/60 p-3 text-xs text-foreground"
        >
          {statusNote}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        {/* Header */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Contract Header
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="contract-number" className="text-xs font-medium">
                Contract Number
              </label>
              <Input
                id="contract-number"
                required
                placeholder="e.g. CNT-2026-0042"
                value={contractNumber}
                onChange={(e) => setContractNumber(e.target.value)}
                className="h-9 rounded-md font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="supplier-name" className="text-xs font-medium">
                Supplier Name
              </label>
              <Input
                id="supplier-name"
                required
                placeholder="e.g. Accra Office Supplies Ltd"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="award-date" className="text-xs font-medium">
                Award Date
              </label>
              <Input
                id="award-date"
                type="date"
                value={awardDate}
                onChange={(e) => setAwardDate(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="expiry-date" className="text-xs font-medium">
                Expiry Date
              </label>
              <Input
                id="expiry-date"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="contract-notes" className="text-xs font-medium">
                Notes (optional)
              </label>
              <Input
                id="contract-notes"
                placeholder="Delivery terms, lot references, or remarks..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="h-9 rounded-md text-xs"
              />
            </div>
          </div>
        </section>

        {/* Lines */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Contract Lines
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLine}
              className="h-8 rounded-md text-xs"
            >
              <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
              Add Line
            </Button>
          </div>

          <div className="space-y-3">
            {lines.map((line, index) => {
              const filtered = line.itemQuery.trim()
                ? catalog.filter((item) =>
                    `${item.code} ${item.name}`
                      .toLowerCase()
                      .includes(line.itemQuery.trim().toLowerCase()),
                  )
                : catalog;

              const lineTotal =
                (Number(line.orderedQuantity) || 0) *
                (Number(line.unitPrice) || 0);

              return (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background p-3 md:grid-cols-12 md:items-end"
                >
                  <div className="space-y-1 md:col-span-5">
                    <label className="text-[11px] text-muted-foreground">
                      Item
                    </label>
                    <Input
                      placeholder="Filter items..."
                      value={line.itemQuery}
                      onChange={(e) =>
                        updateLine(index, { itemQuery: e.target.value })
                      }
                      className="mb-1.5 h-8 rounded-md text-xs"
                    />
                    <select
                      aria-label={`Contract line ${index + 1} item`}
                      value={line.itemId}
                      onChange={(e) =>
                        updateLine(index, { itemId: e.target.value })
                      }
                      className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-xs"
                    >
                      <option value="">Select item...</option>
                      {filtered.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} — {item.name}
                          {item.baseUnitSymbol
                            ? ` (${item.baseUnitSymbol})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[11px] text-muted-foreground">
                      Ordered Qty
                    </label>
                    <Input
                      type="number"
                      min="0.0001"
                      step="any"
                      value={line.orderedQuantity}
                      onChange={(e) =>
                        updateLine(index, { orderedQuantity: e.target.value })
                      }
                      className="h-9 rounded-md font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-2">
                    <label className="text-[11px] text-muted-foreground">
                      Unit Price (GHS)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) =>
                        updateLine(index, { unitPrice: e.target.value })
                      }
                      className="h-9 rounded-md font-mono text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 md:col-span-3">
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatGhs(lineTotal) || "GHS 0.00"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove line ${index + 1}`}
                      disabled={lines.length <= 1}
                      onClick={() => removeLine(index)}
                      className="h-8 w-8 text-destructive"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end border-t border-border pt-3 text-xs">
            <span className="text-muted-foreground">Estimated Total: </span>
            <strong className="ml-2 font-mono text-sm tabular-nums text-foreground">
              {formatGhs(estimatedTotal) || "GHS 0.00"}
            </strong>
          </div>
        </section>

        {/* Award-letter & contract photos */}
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Award-Letter &amp; Contract Photos
              </h2>
              <p className="text-xs text-muted-foreground">
                A contract photo is required on the server before recording the
                first receipt. Photos are resized to ~2400 px before upload.
              </p>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
              <Upload aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Add photos</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={handlePhotoFiles}
                className="sr-only"
              />
            </label>
          </div>

          {stagedPhotos.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stagedPhotos.map((photo, index) => (
                <div
                  key={photo.id}
                  className="space-y-2 rounded-md border border-border bg-background p-3"
                >
                  <div className="flex h-36 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                    <img
                      src={photo.previewUrl}
                      alt={`Staged page ${index + 1}`}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-muted-foreground">
                      Page {index + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === 0}
                        onClick={() => movePhoto(index, -1)}
                        className="h-7 px-2 text-xs"
                      >
                        Up
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === stagedPhotos.length - 1}
                        onClick={() => movePhoto(index, 1)}
                        className="h-7 px-2 text-xs"
                      >
                        Down
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removePhoto(photo.id)}
                        className="h-7 px-2 text-destructive"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <div className="flex items-center justify-end gap-2">
          <Link
            to="/storekeeper/contracts"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-xs font-medium hover:bg-muted"
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={submitting}
            className="h-9 rounded-md bg-primary px-4 text-xs text-primary-foreground"
          >
            {submitting ? "Creating..." : "Create Contract"}
          </Button>
        </div>
      </form>
    </div>
  );
}
