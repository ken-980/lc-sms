/**
 * @file LedgersHomePage.tsx
 * @description Four ledger cards (IT, Printing, Stationery, General) with open book status and creation action.
 */
import { useCallback, useEffect, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import { Link, useRouteLoaderData } from "react-router";
import { Button } from "@/components/ui/button";
import {
  createLedgerBook,
  fetchLedgerBooks,
} from "../../api/stores.ledger-books.api";
import type { StoresSessionLoaderData } from "../../types/auth.types.stores";
import type {
  LedgerBookSummary,
  LedgerBookType,
} from "../../types/ledger-book.types";

const LEDGER_TYPES: { type: LedgerBookType; label: string }[] = [
  { type: "IT", label: "IT" },
  { type: "PRINTING", label: "Printing" },
  { type: "STATIONERY", label: "Stationery" },
  { type: "GENERAL", label: "General" },
];

/**
 * Renders `/storekeeper/stock`.
 */
export function LedgersHomePage() {
  const rootData = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const roles = rootData?.user?.roles ?? [];
  const isSenior = roles.includes("SENIOR_STORE_KEEPER");

  const [books, setBooks] = useState<LedgerBookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingType, setCreatingType] = useState<LedgerBookType | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchLedgerBooks({ status: "OPEN" });
      setBooks(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load ledgers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateBook = async (ledgerType: LedgerBookType) => {
    setCreatingType(ledgerType);
    setError(null);
    try {
      await createLedgerBook(ledgerType);
      await load();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not create ledger book.",
      );
    } finally {
      setCreatingType(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Allocated Store Ledgers
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Select a ledger type to open its active 200-page book.
          </p>
        </div>

        {isSenior ? (
          <Link
            to="/storekeeper/stock/books"
            className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
          >
            All Ledger Books
          </Link>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {LEDGER_TYPES.map(({ type, label }) => {
          const openBook = books.find((b) => b.ledgerType === type);
          return (
            <div
              key={type}
              className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-foreground">
                    {label}
                  </h2>
                  <BookOpen
                    aria-hidden="true"
                    className="h-4 w-4 text-muted-foreground"
                  />
                </div>

                {loading ? (
                  <p className="text-xs text-muted-foreground">
                    Checking book...
                  </p>
                ) : openBook ? (
                  <>
                    <p className="font-mono text-xs font-semibold text-foreground">
                      {openBook.title}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-muted-foreground">
                      {openBook.pagesUsed} of {openBook.pagesTotal} pages used
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">No open book</p>
                )}
              </div>

              {openBook ? (
                <Link
                  to={`/storekeeper/stock/books/${encodeURIComponent(openBook.id)}`}
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Open book
                </Link>
              ) : isSenior ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={creatingType === type}
                  onClick={() => void handleCreateBook(type)}
                  className="h-9 w-full rounded-md text-xs"
                >
                  <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  {creatingType === type
                    ? "Creating..."
                    : `Create ${label} book`}
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
