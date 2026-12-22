/**
 * @file AddUnitModal.tsx
 * @description Modal for creating a Unit of Measure with auto-uppercased code and 409 duplicate handling.
 */
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUnitOfMeasure } from "../../api/stores.stock.api";
import type { UnitOfMeasure } from "../../types/stock.types";

interface AddUnitModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (unit: UnitOfMeasure) => void;
}

export function AddUnitModal({ open, onClose, onCreated }: AddUnitModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [allowsDecimals, setAllowsDecimals] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCode("");
      setName("");
      setAllowsDecimals(false);
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = code.trim().toUpperCase();
    const normalizedName = name.trim();

    if (!normalizedCode || normalizedCode.length > 16) {
      setError("Code is required (max 16 characters).");
      return;
    }
    if (!normalizedName || normalizedName.length > 50) {
      setError("Name is required (max 50 characters).");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createUnitOfMeasure({
        code: normalizedCode,
        name: normalizedName,
        allowsDecimals,
      });
      onCreated(created);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setError(`A unit with code "${normalizedCode}" already exists.`);
      } else {
        setError(
          err instanceof ApiError ? err.message : "Failed to create unit.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-unit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 id="add-unit-title" className="text-base font-semibold">
            Add Unit of Measure
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close modal"
            disabled={submitting}
            onClick={onClose}
            className="h-8 w-8 rounded-md"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="uom-code">Code *</Label>
            <Input
              id="uom-code"
              maxLength={16}
              required
              placeholder="e.g. BOX"
              value={code}
              disabled={submitting}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="h-9 font-mono text-xs uppercase"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="uom-name">Name *</Label>
            <Input
              id="uom-name"
              maxLength={50}
              required
              placeholder="e.g. Box"
              value={name}
              disabled={submitting}
              onChange={(e) => setName(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={allowsDecimals}
              disabled={submitting}
              onChange={(e) => setAllowsDecimals(e.target.checked)}
              className="h-4 w-4 rounded border-input"
            />
            <span>Allows decimal quantities</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Save unit"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
