/**
 * @file RequisitionSignaturesPanel.tsx
 * @description Renders historical signature snapshots attached to a requisition or SIV record via `/api/v1/account/signatures/:id/image`.
 */
// import { AuthenticatedImage } from "@/components/media/AuthenticatedImage";
// import { getDocumentSignatureImageUrl } from "@/department/api/department.account.api";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { getDocumentSignatureImageUrl } from "@/departments/api/department.account.api";
import type { RequisitionSignatureRecord } from "../api/department.requisitions.api";

export interface RequisitionSignaturesPanelProps {
  signatures: RequisitionSignatureRecord[];
}

/**
 * Displays each signer's signature snapshot, role label, name, and timestamp.
 */
export function RequisitionSignaturesPanel({
  signatures,
}: RequisitionSignaturesPanelProps) {
  if (!signatures || signatures.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3 rounded-md border border-border bg-card p-4 shadow-xs">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Authorizing Signatures
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {signatures.map((sig, idx) => (
          <div
            key={`${sig.signatureId}-${idx}`}
            className="flex flex-col justify-between rounded-md border border-border bg-background p-3 text-xs"
          >
            <div className="flex h-20 items-center justify-center rounded-md border border-dashed border-border bg-white p-2">
              <AuthenticatedImage
                src={
                  sig.signatureId
                    ? getDocumentSignatureImageUrl(sig.signatureId)
                    : null
                }
                alt={`Signature of ${sig.signedByName}`}
                className="max-h-14 max-w-full object-contain"
                fallback={
                  <span className="text-[11px] text-muted-foreground">
                    Signed electronically
                  </span>
                }
              />
            </div>

            <div className="mt-2.5 border-t border-border pt-2">
              <div className="font-semibold text-foreground">
                {sig.signedByName}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {sig.roleLabel}
              </div>
              {sig.signedAt ? (
                <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                  {sig.signedAt}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
