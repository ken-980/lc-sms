/**
 * @file LedgerBooksPage.tsx
 * @description Senior Storekeeper list of all ledger books with usage and book creation.
 */
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/stores/components/dashboard/StatusPill";
import {
  createLedgerBook,
  fetchLedgerBooks,
} from "../../api/stores.ledger-books.api";
import type {
  LedgerBookSummary,
  LedgerBookType,
} from "../../types/ledger-book.types";

const TYPES: LedgerBookType[] = ["IT", "PRINTING", "STATIONERY", "GENERAL"];

export function LedgerBooksPage() {
  const [books, setBooks] = useState<LedgerBookSummary[]>([]);
  const [selectedType, setSelectedType] =
    useState<LedgerBookType>("STATIONERY");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBooks(await fetchLedgerBooks());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load books.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      await createLedgerBook(selectedType);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not create book.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Ledger Books
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Inspect page usage across all books or open the next book for a
            type.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as LedgerBookType)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <Button
            type="button"
            disabled={busy}
            onClick={() => void handleCreate()}
            className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
          >
            <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            Create next book
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-md border border-border bg-card shadow-xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/60 font-semibold text-foreground">
              <th scope="col" className="px-3 py-2.5">
                Book
              </th>
              <th scope="col" className="px-3 py-2.5">
                Type
              </th>
              <th scope="col" className="px-3 py-2.5">
                Status
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Usage
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                Open
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Loading ledger books...
                </td>
              </tr>
            ) : (
              books.map((book) => (
                <tr key={book.id} className="hover:bg-muted/40">
                  <td className="px-3 py-2.5 font-mono font-semibold text-foreground">
                    {book.title}
                  </td>
                  <td className="px-3 py-2.5">{book.ledgerType}</td>
                  <td className="px-3 py-2.5">
                    <StatusPill
                      label={book.status}
                      tone={book.status === "OPEN" ? "success" : "warning"}
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {book.pagesUsed} / {book.pagesTotal}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Link
                      to={`/storekeeper/stock/books/${encodeURIComponent(book.id)}`}
                      className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Contents
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
