/**
 * @file CreateDepartmentForm.tsx
 * @description Create-only department form with no head selector and verbatim API error display.
 */
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createDepartment } from "../../api/admin.departments.api";
import type { DepartmentDetail } from "../../types/department.types";

interface CreateDepartmentFormProps {
  onCreated?: (department: DepartmentDetail) => void;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

export function CreateDepartmentForm({ onCreated }: CreateDepartmentFormProps) {
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const created = await createDepartment({
        name,
        shortName: shortName || null,
        code: code || null,
      });
      setName("");
      setShortName("");
      setCode("");
      onCreated?.(created);
    } catch (err: unknown) {
      setErrorMessage(getApiErrorMessage(err, "Failed to create department."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs"
    >
      <div>
        <h2 className="text-base font-semibold text-foreground">
          Create Department
        </h2>
        <p className="text-xs text-muted-foreground">
          Assign a Department Head on the department detail page after staff are
          added.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="dept-name">Department name</Label>
          <Input
            id="dept-name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            className="h-9 text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dept-short-name">Short name (ledger label)</Label>
          <Input
            id="dept-short-name"
            name="shortName"
            maxLength={24}
            placeholder="e.g. Estate, Dir. Sec."
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            disabled={submitting}
            className="h-9 text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="dept-code">Code (optional)</Label>
          <Input
            id="dept-code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={submitting}
            className="h-9 font-mono text-xs"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={submitting}
          className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
        >
          {submitting ? "Creating..." : "Create department"}
        </Button>
      </div>
    </form>
  );
}
