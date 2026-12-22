/**
 * @file EntrySignatureCard.tsx
 * @description Displays a signer's name, rank, timestamp, and authenticated signature image.
 */
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { formatLedgerDate } from "./ledger.format";
import type { LedgerActorSignature } from "../../types/ledger-entry-details.types";

interface EntrySignatureCardProps {
  label: string;
  signature?: LedgerActorSignature | null;
}

export function EntrySignatureCard({
  label,
  signature,
}: EntrySignatureCardProps) {
  return (
    <div className="space-y-1.5 rounded-md border border-border bg-background p-3 text-xs">
      <p className="font-semibold text-foreground">{label}</p>
      {signature ? (
        <>
          <p className="text-foreground">
            {signature.name}
            {signature.rank ? (
              <span className="text-muted-foreground"> ({signature.rank})</span>
            ) : null}
          </p>
          {signature.signedAt ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              {formatLedgerDate(signature.signedAt)}
            </p>
          ) : null}
          {signature.imageUrl ? (
            <AuthenticatedImage
              src={signature.imageUrl}
              alt={`${label} signature`}
              className="mt-1 h-12 object-contain"
            />
          ) : (
            <p className="text-[11px] italic text-muted-foreground">
              No signature image recorded
            </p>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">—</p>
      )}
    </div>
  );
}
