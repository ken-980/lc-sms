/**
 * @file LedgerYearBanner.tsx
 * @description Persistent Stores status banner showing open year or LEDGER_CLOSED lock state.
 */
import { useEffect, useState } from "react";
import { Lock, BookOpenCheck } from "lucide-react";
import { fetchLedgerYearStatus } from "../../api/stores.ledger-books.api";
import type { LedgerYearStatus } from "../../types/ledger-book.types";

function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Accra",
  });
}

/**
 * Renders the Stores year status banner on all Stores screens.
 */
export function LedgerYearBanner() {
  const [yearState, setYearState] = useState<LedgerYearStatus | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLedgerYearStatus()
      .then((res) => {
        if (active) setYearState(res);
      })
      .catch(() => {
        // Non-blocking if user lacks ledger:read
      });
    return () => {
      active = false;
    };
  }, []);

  if (!yearState) return null;

  if (yearState.movementsLocked || yearState.status !== "OPEN") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-4 flex items-center gap-2.5 rounded-md border border-destructive/40 bg-destructive/15 px-4 py-2.5 text-xs font-medium text-destructive"
      >
        <Lock aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span>
          Ledger closed: stock movement is locked until the new year is opened{" "}
          <span className="font-mono">(LEDGER_CLOSED)</span>.
        </span>
      </div>
    );
  }

  const openedLabel = formatShortDate(yearState.openedOn);

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex items-center gap-2.5 rounded-md border border-border bg-card px-4 py-2 text-xs text-muted-foreground shadow-2xs"
    >
      <BookOpenCheck
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-primary"
      />
      <span>
        Ledger open for{" "}
        <strong className="font-mono text-foreground">{yearState.year}</strong>
        {openedLabel ? ` since ${openedLabel}` : ""}.
      </span>
    </div>
  );
}
