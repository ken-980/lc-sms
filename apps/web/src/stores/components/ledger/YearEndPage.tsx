/**
 * @file YearEndPage.tsx
 * @description Senior Storekeeper Year-End page with preflight blockers, closing-page count, opening date picker, preview lines, signature preview, and re-auth.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarCheck, Lock, RefreshCw } from "lucide-react";
import { Link, useRouteLoaderData } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { fetchLedgerYearStatus } from "../../api/stores.ledger-books.api";
import {
  closeLedgerYear,
  fetchYearClosePreview,
  fetchYearOpenPreview,
  openLedgerYear,
} from "../../api/stores.year-end.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type { LedgerYearStatus } from "../../types/ledger-book.types";
import type {
  YearClosePreview,
  YearOpenPreview,
} from "../../types/ledger-year-end.types";

function todayAccraIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function YearEndPage() {
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const user = rootData?.user;
  const hasSignature = Boolean(user?.signatureImageUrl);

  const [yearState, setYearState] = useState<LedgerYearStatus | null>(null);
  const [closePreview, setClosePreview] = useState<YearClosePreview | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Close year modal
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeReason, setCloseReason] = useState("");
  const [closeBusy, setCloseBusy] = useState(false);

  // Open new year state
  const todayIso = useMemo(() => todayAccraIso(), []);
  const targetYear =
    (yearState?.year ?? new Date().getUTCFullYear()) +
    (yearState?.status === "CLOSED" ? 1 : 0);
  const [openDate, setOpenDate] = useState<string>(() => {
    const y = todayIso.slice(0, 4);
    return `${y}-01-04`;
  });
  const [openPreview, setOpenPreview] = useState<YearOpenPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [openBusy, setOpenBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [status, preview] = await Promise.all([
        fetchLedgerYearStatus(),
        fetchYearClosePreview().catch(() => null),
      ]);
      setYearState(status);
      setClosePreview(preview);
      const nextY = status.status === "CLOSED" ? status.year + 1 : status.year;
      setOpenDate((prev) =>
        prev.startsWith(`${nextY}-`) ? prev : `${nextY}-01-04`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load year-end status.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLoadOpenPreview = async () => {
    setPreviewBusy(true);
    setError(null);
    try {
      const preview = await fetchYearOpenPreview(openDate);
      setOpenPreview(preview);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not preview opening lines.",
      );
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleCloseYear = async () => {
    if (!yearState) return;
    setCloseBusy(true);
    setError(null);
    try {
      await closeLedgerYear({
        year: yearState.year,
        reason: closeReason.trim() || undefined,
      });
      setCloseOpen(false);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not close year.");
    } finally {
      setCloseBusy(false);
    }
  };

  const handleOpenYear = async () => {
    setOpenBusy(true);
    setError(null);
    try {
      await openLedgerYear({
        year: openPreview?.year ?? targetYear,
        openedOn: openDate,
      });
      setOpenModal(false);
      await load();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not open ledger year.",
      );
    } finally {
      setOpenBusy(false);
    }
  };

  const blockers = closePreview?.blockers ?? [];
  const isLocked = Boolean(
    yearState?.movementsLocked || yearState?.status !== "OPEN",
  );
  const minOpenDate = `${targetYear}-01-01`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Ledger Year-End &amp; Rollover
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Preflight blockers, close the active ledger year, or open a new year
            with opening stock markers.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          className="h-9 rounded-md text-xs"
        >
          <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {/* Current Year Status */}
      <section className="grid grid-cols-1 gap-4 rounded-md border border-border bg-card p-5 shadow-xs sm:grid-cols-4 text-xs">
        <div>
          <p className="text-muted-foreground">Current Year</p>
          <p className="mt-1 font-mono text-base font-bold text-foreground">
            {loading ? "—" : (yearState?.year ?? "—")}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Status</p>
          <div className="mt-1">
            {yearState ? (
              <StatusPill
                label={yearState.status}
                tone={yearState.status === "OPEN" ? "success" : "destructive"}
              />
            ) : (
              "—"
            )}
          </div>
        </div>
        <div>
          <p className="text-muted-foreground">Opened On</p>
          <p className="mt-1 font-mono text-foreground">
            {yearState?.openedOn ? formatLedgerDate(yearState.openedOn) : "—"}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Stock Movement</p>
          <p className="mt-1 font-semibold text-foreground">
            {isLocked ? "Locked (LEDGER_CLOSED)" : "Open"}
          </p>
        </div>
      </section>

      {/* Close Year Section */}
      {yearState?.status === "OPEN" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Close Ledger Year {yearState.year}
              </h2>
              <p className="text-xs text-muted-foreground">
                Active pages that will receive a closing line:{" "}
                <strong className="font-mono tabular-nums text-foreground">
                  {closePreview?.closingPagesCount ?? 0}
                </strong>
              </p>
            </div>
            <Button
              type="button"
              disabled={blockers.length > 0 || loading}
              onClick={() => setCloseOpen(true)}
              className="h-9 rounded-md bg-destructive text-xs text-destructive-foreground"
            >
              <Lock aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              Close Year {yearState.year}
            </Button>
          </div>

          {blockers.length > 0 ? (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-destructive">
                <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                Resolve {blockers.length} blocker(s) before closing the year
              </p>
              <ul className="space-y-1.5">
                {blockers.map((b) => (
                  <li
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-background/80 px-3 py-2"
                  >
                    <span>
                      <strong className="font-mono">{b.reference}</strong> —{" "}
                      {b.summary}
                    </span>
                    <Link
                      to={b.href}
                      className="font-semibold text-primary underline"
                    >
                      Resolve
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No pending receipts or vouchers awaiting countersignature.
            </p>
          )}
        </section>
      ) : null}

      {/* Open New Year Section */}
      {isLocked ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Open Ledger Year {targetYear}
          </h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 text-xs">
              <label className="font-medium">
                Opening date (1 January to today, Africa/Accra)
              </label>
              <Input
                type="date"
                min={minOpenDate}
                max={todayIso}
                value={openDate}
                onChange={(e) => setOpenDate(e.target.value)}
                className="h-9 w-52 font-mono text-xs"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={previewBusy}
              onClick={() => void handleLoadOpenPreview()}
              className="h-9 rounded-md text-xs"
            >
              {previewBusy ? "Loading preview..." : "Preview opening lines"}
            </Button>
            <Button
              type="button"
              disabled={!openPreview}
              onClick={() => setOpenModal(true)}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              <CalendarCheck
                aria-hidden="true"
                className="mr-1.5 h-3.5 w-3.5"
              />
              Open Year {targetYear}
            </Button>
          </div>

          {openPreview ? (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
                    <th className="px-3 py-2">Article</th>
                    <th className="px-3 py-2">Book / Page</th>
                    <th className="px-3 py-2 text-right">Opening Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {openPreview.lines.map((line) => (
                    <tr key={line.folioId}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold">
                          {line.articleCode}
                        </span>{" "}
                        {line.articleName}
                      </td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">
                        {line.bookTitle}, page {line.pageNumber}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                        {formatTrimmedQuantity(line.openingBalance, {
                          allowZero: true,
                        })}{" "}
                        {line.unitSymbol}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Close Confirmation Modal */}
      {closeOpen && yearState ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Close Year {yearState.year}
            </h2>
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
            >
              This is irreversible. {closePreview?.closingPagesCount ?? 0}{" "}
              active pages will receive a closing line and stock movements will
              lock.
            </div>
            <Input
              placeholder="Optional closing note..."
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              className="h-9 text-xs"
            />
            <SignatureBlock
              hasSignature={hasSignature}
              name={user?.fullName}
              rank={user?.rank}
              imageUrl={user?.signatureImageUrl}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCloseOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={closeBusy || !hasSignature}
                onClick={() => void handleCloseYear()}
                className="bg-destructive text-destructive-foreground"
              >
                {closeBusy ? "Closing..." : "Sign and close year"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Open Confirmation Modal */}
      {openModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-md border border-border bg-card p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-foreground">
              Open Year {targetYear} ({formatLedgerDate(openDate)})
            </h2>
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
            >
              This is irreversible and writes opening stock lines across{" "}
              {openPreview?.openingLinesCount ?? 0} active pages.
            </div>
            <SignatureBlock
              hasSignature={hasSignature}
              name={user?.fullName}
              rank={user?.rank}
              imageUrl={user?.signatureImageUrl}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpenModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={openBusy || !hasSignature}
                onClick={() => void handleOpenYear()}
                className="bg-primary text-primary-foreground"
              >
                {openBusy ? "Opening..." : "Sign and open year"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SignatureBlock({
  hasSignature,
  name,
  rank,
  imageUrl,
}: {
  hasSignature: boolean;
  name?: string;
  rank?: string | null;
  imageUrl?: string | null;
}) {
  if (!hasSignature) {
    return (
      <div
        role="alert"
        className="space-y-1 rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs"
      >
        <p className="font-semibold text-destructive">Signature required</p>
        <Link
          to="/storekeeper/account"
          className="font-semibold text-primary underline"
        >
          Go to My account, Signature
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-1 rounded-md border border-border bg-background p-3 text-xs">
      <p className="text-muted-foreground">
        Your signature will be applied automatically
      </p>
      <p className="font-semibold text-foreground">
        {name ?? "Senior Storekeeper"}
        {rank ? ` (${rank})` : ""}
      </p>
      <AuthenticatedImage
        src={imageUrl!}
        alt="Signature preview"
        className="h-12 object-contain"
      />
    </div>
  );
}
