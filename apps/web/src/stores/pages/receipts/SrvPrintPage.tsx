/**
 * @file SrvPrintPage.tsx
 * @description Printable Store Form 3 layout with whole-number-only quantity words and both signatures.
 */
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { useParams } from "react-router";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { Button } from "@/components/ui/button";
import {
  formatGhs,
  formatLedgerDate,
  formatTrimmedQuantity,
} from "@/stores/components/ledger/ledger.format";
import { numberToWords } from "@/lib/numberToWords";
import { fetchSrvPrintView } from "../../api/stores.srv.api";
import type { SrvDetail } from "../../types/srv.types";

function wholeNumberWords(qty: number): string {
  if (!Number.isInteger(qty) || qty < 0) return "";
  return numberToWords(qty);
}

/**
 * Renders `/storekeeper/receipts/:id/print`.
 */
export function SrvPrintPage() {
  const { id } = useParams();
  const [srv, setSrv] = useState<SrvDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void fetchSrvPrintView(id)
      .then((res) => setSrv(res.printView))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Failed to load print view."),
      );
  }, [id]);

  if (error) {
    return <div className="p-6 text-xs text-destructive">{error}</div>;
  }

  if (!srv) {
    return <div className="p-6 text-xs text-muted-foreground">Loading Store Form 3...</div>;
  }

  const recorderSig = srv.signatures?.find((s) => s.role === "RECORDER");
  const verifierSig = srv.signatures?.find((s) => s.role === "VERIFIER");

  return (
    <div className="mx-auto max-w-4xl space-y-4 bg-white p-8 text-black print:p-0">
      <div className="flex justify-end print:hidden">
        <Button
          onClick={() => window.print()}
          size="sm"
          type="button"
        >
          <Printer className="mr-1.5 h-4 w-4"/>
          Print Store Form 3
        </Button>
      </div>

      <header className="border-b-2 border-black pb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide">
          Store Form 3 &mdash; Stores Receipt Voucher (SRV)
        </p>
        <h1 className="font-mono text-lg font-bold">{srv.srvNumber}</h1>
        <p className="text-xs">
          Date: {formatLedgerDate(srv.receiptDate)} &bull; Received from:{" "}
          <strong>{srv.receivedFrom}</strong>
        </p>
      </header>

      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="bg-neutral-100">
            <th className="border border-black p-2 text-left">Item</th>
            <th className="border border-black p-2 text-left">Ledger Folio</th>
            <th className="border border-black p-2 text-right">Qty (Figures)</th>
            <th className="border border-black p-2 text-left">Qty (Words)</th>
            <th className="border border-black p-2 text-left">Credit To</th>
            <th className="border border-black p-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {srv.lines.map((line, i) => (
            <tr key={line.id ?? i}>
              <td className="border border-black p-2">
                {line.itemCode ? `${line.itemCode} — ` : ""}
                {line.itemName ?? line.itemId}
              </td>
              <td className="border border-black p-2 font-mono">
                {line.folioNumber ?? "—"}
              </td>
              <td className="border border-black p-2 text-right font-mono tabular-nums">
                {formatTrimmedQuantity(line.acceptedQty, { allowZero: true })}
              </td>
              <td className="border border-black p-2 italic">
                {wholeNumberWords(line.acceptedQty) || "—"}
              </td>
              <td className="border border-black p-2 font-mono text-[11px]">
                {[
                  line.accounting?.creditGroup,
                  line.accounting?.creditHead,
                  line.accounting?.creditItem,
                ]
                  .filter(Boolean)
                  .join(" / ") || "—"}
              </td>
              <td className="border border-black p-2 text-right font-mono tabular-nums">
                {formatGhs(line.lineTotal) || "GHS 0.00"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="grid grid-cols-2 gap-8 pt-6 text-xs">
        <div className="space-y-1 border-t border-black pt-2">
          <p className="font-semibold">Recorded by</p>
          <p>
            {recorderSig?.name ?? "—"}
            {recorderSig?.rank ? ` (${recorderSig.rank})` : ""}
          </p>
          {recorderSig?.signatureImageUrl ? (
            <AuthenticatedImage
              alt="Recorder signature"
              className="h-12 object-contain"
              src={recorderSig.signatureImageUrl}
            />
          ) : null}
        </div>
        <div className="space-y-1 border-t border-black pt-2">
          <p className="font-semibold">Verified &amp; Posted by</p>
          <p>
            {verifierSig?.name ?? "—"}
            {verifierSig?.rank ? ` (${verifierSig.rank})` : ""}
          </p>
          {verifierSig?.signatureImageUrl ? (
            <AuthenticatedImage
              alt="Verifier signature"
              className="h-12 object-contain"
              src={verifierSig.signatureImageUrl}
            />
          ) : null}
        </div>
      </footer>
    </div>
  );
}