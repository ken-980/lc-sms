/**
 * @file DocumentSignatureBlock.tsx
 * @description Renders a requisition or SIV signature block with image stream from `/api/v1/account/signatures/:id/image`.
 */
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { API_V1_PREFIX, apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import type {
  DocumentSignatureCapacity,
  RequisitionSignatureRecord,
} from "@/admin/api/departments.api";

export interface DocumentSignatureBlockProps {
  signature: RequisitionSignatureRecord;
  className?: string;
}

const CAPACITY_LABELS: Record<string, string> = {
  REQUESTER: "Requested By",
  DEPARTMENT_HEAD_APPROVER: "Approved By",
  STORE_KEEPER: "Issued By",
  SUPERVISING_OFFICER: "Countersigned By",
  COLLECTOR: "Collected By",
};

export function formatSignatureCapacity(
  capacity?: DocumentSignatureCapacity,
  roleLabel?: string,
): string {
  const key = (capacity ?? "").trim().toUpperCase();
  if (key && CAPACITY_LABELS[key]) {
    return CAPACITY_LABELS[key];
  }
  if (roleLabel && roleLabel.trim()) {
    return roleLabel.trim();
  }
  return "Authorized Signatory";
}

function buildSignatureImageEndpoint(signatureImageId: string): string {
  const baseUrl = API_V1_PREFIX.replace(/\/+$/, "");
  const encodedId = encodeURIComponent(signatureImageId);
  if (/\/api\/v1$/i.test(baseUrl)) {
    return `${baseUrl}/account/signatures/${encodedId}/image`;
  }
  return `${baseUrl}/api/v1/account/signatures/${encodedId}/image`;
}

export function DocumentSignatureBlock({
  signature,
  className,
}: DocumentSignatureBlockProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const imageId = signature.signatureImageId || signature.signatureId || null;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    setImageError(false);
    setBlobUrl(null);

    if (!imageId) {
      return;
    }

    const endpoint = buildSignatureImageEndpoint(imageId);

    void apiRequest<Blob>({
      url: endpoint,
      method: "GET",
      responseType: "blob",
    })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) {
          setImageError(true);
        }
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [imageId]);

  const capacityLabel = formatSignatureCapacity(
    signature.capacity,
    signature.roleLabel,
  );

  const showImage = Boolean(blobUrl) && !imageError;

  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-background p-3 text-xs print:break-inside-avoid print:border-black/40 print:bg-white",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {capacityLabel}
        </span>
        <ShieldCheck
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-primary print:hidden"
        />
      </div>

      <div className="flex h-20 items-center justify-center rounded-md border border-dashed border-border bg-white p-2 print:border-black/30">
        {showImage && blobUrl ? (
          <img
            src={blobUrl}
            alt={`${capacityLabel} — ${signature.signedByName}`}
            onError={() => setImageError(true)}
            className="max-h-14 max-w-full object-contain"
          />
        ) : (
          <span className="text-[11px] text-muted-foreground">
            Signed electronically
          </span>
        )}
      </div>

      <div className="mt-2.5 space-y-0.5 border-t border-border pt-2 print:border-black/30">
        <div className="font-semibold text-foreground print:text-black">
          {signature.signedByName}
        </div>
        {signature.signerRankSnapshot ? (
          <div className="text-[11px] text-muted-foreground print:text-black/75">
            {signature.signerRankSnapshot}
          </div>
        ) : null}
        {signature.signedAt ? (
          <div className="font-mono text-[10px] text-muted-foreground print:text-black/70">
            {signature.signedAt}
          </div>
        ) : null}
      </div>
    </div>
  );
}
