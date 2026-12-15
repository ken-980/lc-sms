/**
 * @file RequisitionSignaturesPanel.tsx
 * @description Renders historical signature snapshots attached to a requisition or SIV record.
 */
// import { DocumentSignatureBlock } from "@/components/signatures/DocumentSignatureBlock";
import { DocumentSignatureBlock } from "@/components/signatures/ocumentSignatureBlock";
import type { RequisitionSignatureRecord } from "@/requisitions/api/department.requisitions.api";

export interface RequisitionSignaturesPanelProps {
  signatures: RequisitionSignatureRecord[];
}

/**
 * Displays each signer's signature snapshot, capacity/role label, name, rank, and timestamp.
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
          <DocumentSignatureBlock
            key={sig.id || `${sig.signatureId}-${idx}`}
            signature={sig}
          />
        ))}
      </div>
    </section>
  );
}
