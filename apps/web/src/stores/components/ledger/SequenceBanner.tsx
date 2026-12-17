/**
 * @file SequenceBanner.tsx
 * @description Dismissible polite live-region alert when ledger sequence verification is unverified.
 */
import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface SequenceBannerProps {
  sequenceVerified: boolean;
  unverifiedCount?: number;
}

/**
 * Displays a non-blocking, dismissible warning banner when `meta.sequenceVerified` is false.
 */
export function SequenceBanner({
  sequenceVerified,
  unverifiedCount = 0,
}: SequenceBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (sequenceVerified || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/15 p-3 text-xs text-foreground"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
        />
        <p className="font-medium">
          Ledger sequence could not be verified for {unverifiedCount} rows.
        </p>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Dismiss sequence verification notice"
        onClick={() => setDismissed(true)}
        className="h-6 w-6 shrink-0 rounded-md"
      >
        <X aria-hidden="true" className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
