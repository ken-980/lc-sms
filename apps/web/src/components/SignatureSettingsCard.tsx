/**
 * @file SignatureSettingsCard.tsx
 * @description Signature image preview, upload (raw PNG/JPEG <= 5 MB), and removal UI for users with `capabilities.canSign`.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, FileSignature, Trash2, Upload } from "lucide-react";
import { ApiError } from "@/lib/api";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  deleteAccountSignature,
  fetchAccountSignature,
  getActiveSignatureImageUrl,
  previewAccountSignature,
  saveAccountSignature,
  type AccountSignatureStatus,
} from "@/departments/api/department.account.api";

const ALLOWED_SIGNATURE_TYPES = ["image/png", "image/jpeg"];
const MAX_SIGNATURE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface SignatureSettingsCardProps {
  onSignatureChanged?: (hasSignature: boolean) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Manages the user's digital signature image used when signing requisitions and store vouchers.
 */
export function SignatureSettingsCard({
  onSignatureChanged,
}: SignatureSettingsCardProps) {
  const [status, setStatus] = useState<AccountSignatureStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Staged file & server-rendered preview before committing
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Remove confirmation dialog state
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);

  const loadSignature = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchAccountSignature();
      setStatus(data);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Could not load signature status.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSignature();
    return () => {
      setStagedFile(null);
      setPreviewDataUrl(null);
    };
  }, [loadSignature]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!file) return;

    if (!ALLOWED_SIGNATURE_TYPES.includes(file.type)) {
      setErrorMessage(
        "Unsupported file type. Upload a PNG or JPEG signature image.",
      );
      return;
    }
    if (file.size > MAX_SIGNATURE_BYTES) {
      setErrorMessage("Signature image exceeds the 5 MB maximum size.");
      return;
    }

    setPreviewing(true);
    try {
      const res = await previewAccountSignature(file);
      setStagedFile(file);
      setPreviewDataUrl(res.previewDataUrl);
    } catch (err: unknown) {
      setStagedFile(null);
      setPreviewDataUrl(null);
      if (err instanceof ApiError) {
        if (err.status === 413 || err.code === "PAYLOAD_TOO_LARGE") {
          setErrorMessage("Signature image is too large (maximum 5 MB).");
        } else if (
          err.status === 415 ||
          err.code === "UNSUPPORTED_MEDIA_TYPE"
        ) {
          setErrorMessage(
            "Only PNG and JPEG images are accepted for signatures.",
          );
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Could not generate signature preview.");
      }
    } finally {
      setPreviewing(false);
    }
  };

  const handleSaveSignature = async () => {
    if (!stagedFile) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setSaving(true);

    try {
      const updated = await saveAccountSignature(stagedFile);
      setStatus(updated);
      setStagedFile(null);
      setPreviewDataUrl(null);
      setSuccessMessage("Signature image saved.");
      onSignatureChanged?.(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 413 || err.code === "PAYLOAD_TOO_LARGE") {
          setErrorMessage("Signature image exceeds 5 MB.");
        } else if (
          err.status === 415 ||
          err.code === "UNSUPPORTED_MEDIA_TYPE"
        ) {
          setErrorMessage("Unsupported image format. Use PNG or JPEG.");
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Failed to save signature image.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemove = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setRemoving(true);

    try {
      await deleteAccountSignature();
      setStatus({ hasSignature: false, current: null });
      setConfirmRemoveOpen(false);
      setSuccessMessage("Active signature removed.");
      onSignatureChanged?.(false);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Failed to remove signature image.",
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <FileSignature aria-hidden="true" className="h-4 w-4 text-primary" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Official Signature
            </h2>
            <p className="text-xs text-muted-foreground">
              Applied when you sign, approve, or post departmental requisitions.
              PNG or JPEG up to 5 MB.
            </p>
          </div>
        </div>

        <span
          className={
            status?.hasSignature
              ? "rounded-md bg-success/15 px-2 py-0.5 text-xs font-medium text-success"
              : "rounded-md bg-warning/20 px-2 py-0.5 text-xs font-medium text-warning-foreground dark:text-warning"
          }
        >
          {status?.hasSignature ? "Signature on file" : "Not uploaded"}
        </span>
      </div>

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

      {loading ? (
        <Skeleton className="h-32 w-full rounded-md" />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Active signature display */}
          <div className="space-y-2 rounded-md border border-border bg-background p-4">
            <p className="text-xs font-medium text-foreground">
              Active signature
            </p>
            {status?.hasSignature ? (
              <>
                <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-border bg-white p-3">
                  <AuthenticatedImage
                    src={getActiveSignatureImageUrl()}
                    revisionKey={
                      status.current?.uploadedAt ?? status.current?.id
                    }
                    alt="Your current official signature"
                    className="max-h-20 max-w-full object-contain"
                    fallback={
                      <span className="text-xs text-muted-foreground">
                        Unable to render signature image
                      </span>
                    }
                  />
                </div>
                {status.current ? (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {status.current.width}&times;{status.current.height}px
                    &bull; {formatBytes(status.current.sizeBytes)} &bull;
                    Uploaded {status.current.uploadedAt}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                No signature uploaded yet. Upload a clear scan or image of your
                signature on a white background.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {previewing
                    ? "Generating preview..."
                    : status?.hasSignature
                      ? "Replace signature"
                      : "Upload signature"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={previewing || saving}
                  onChange={(e) => void handleFileSelected(e)}
                  className="sr-only"
                />
              </label>

              {status?.hasSignature ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving || removing}
                  onClick={() => setConfirmRemoveOpen(true)}
                  className="rounded-md text-xs text-destructive"
                >
                  <Trash2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>

          {/* Staged preview confirmation panel */}
          <div className="space-y-2 rounded-md border border-border bg-background p-4">
            <p className="text-xs font-medium text-foreground">
              Normalized preview
            </p>
            {previewDataUrl ? (
              <>
                <div className="flex h-28 items-center justify-center rounded-md border border-border bg-white p-3">
                  <img
                    src={previewDataUrl}
                    alt="Normalized signature preview"
                    className="max-h-20 max-w-full object-contain"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Review how your signature will appear on requisition vouchers,
                  then save.
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSaveSignature()}
                    className="rounded-md bg-primary text-xs text-primary-foreground"
                  >
                    {saving ? "Saving..." : "Save signature"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => {
                      setStagedFile(null);
                      setPreviewDataUrl(null);
                    }}
                    className="rounded-md text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                Select a PNG or JPEG file to preview how it will be cropped and
                normalized before saving.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Remove Signature Warning Modal */}
      {confirmRemoveOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-sig-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-warning"
              />
              <div>
                <h3
                  id="remove-sig-title"
                  className="text-sm font-semibold text-foreground"
                >
                  Remove active signature?
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Previously signed and printed requisitions or store vouchers
                  will retain their historical signature snapshot. You will not
                  be able to sign or approve new documents until you upload
                  another signature.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={removing}
                onClick={() => setConfirmRemoveOpen(false)}
                className="rounded-md text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={removing}
                onClick={() => void handleConfirmRemove()}
                className="rounded-md text-xs"
              >
                {removing ? "Removing..." : "Remove signature"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
