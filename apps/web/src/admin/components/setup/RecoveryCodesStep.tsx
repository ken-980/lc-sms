/**
 * @file RecoveryCodesStep.tsx
 * @description Step 4 (`RECOVERY_CODES`): displays single-use recovery codes once with copy, download, print, and confirmation.
 */
import { useEffect, useState } from "react";
import { Check, Copy, Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export interface RecoveryCodesStepProps {
  codes: string[];
  onContinue: () => void;
}

/**
 * Displays the generated one-time recovery codes in memory only; warns that refreshing clears them.
 */
export function RecoveryCodesStep({
  codes,
  onContinue,
}: RecoveryCodesStepProps) {
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      setSavedConfirmed(false);
      setCopied(false);
    };
  }, []);

  const formattedText = codes.join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure; user can download or print.
    }
  };

  const handleDownload = () => {
    const blob = new Blob(
      [
        "Lands Commission Stores Management System — Recovery Codes\n",
        "Each recovery code can be used once.\n\n",
        formattedText,
        "\n",
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "lc-sms-recovery-codes.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h2 className="text-base font-semibold text-foreground">
          Save your recovery codes
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Each code works once if you cannot access your authenticator app.
          These codes exist in memory only and will disappear if you refresh or
          leave this screen. If you lose them, visit My account, Security,
          &ldquo;Regenerate recovery codes&rdquo;.
        </p>
      </div>

      {codes.length === 0 ? (
        <div className="rounded-md border border-warning/40 bg-warning/20 p-4 text-xs text-warning-foreground dark:text-warning">
          Recovery codes are no longer in memory for this session. You can
          continue to your dashboard or regenerate codes under My account &gt;
          Security.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              className="rounded-md text-xs"
            >
              {copied ? (
                <>
                  <Check
                    aria-hidden="true"
                    className="mr-1.5 h-3.5 w-3.5 text-success"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  <span>Copy all</span>
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              className="rounded-md text-xs"
            >
              <Download aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              <span>Download as .txt</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="rounded-md text-xs"
            >
              <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              <span>Print</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/30 p-4 sm:grid-cols-5">
            {codes.map((rc) => (
              <div
                key={rc}
                className="rounded-md border border-border bg-card px-2.5 py-2 text-center font-mono text-xs font-medium text-foreground"
              >
                {rc}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="flex items-center gap-2.5 rounded-md border border-border bg-background p-3">
        <input
          id="confirm-saved-codes"
          type="checkbox"
          checked={savedConfirmed}
          onChange={(e) => setSavedConfirmed(e.target.checked)}
          className="h-4 w-4 rounded-md border-border accent-primary"
        />
        <Label
          htmlFor="confirm-saved-codes"
          className="text-xs font-medium text-foreground"
        >
          I have saved these codes
        </Label>
      </div>

      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="button"
          disabled={!savedConfirmed && codes.length > 0}
          onClick={onContinue}
          className="rounded-md bg-primary text-primary-foreground"
        >
          Continue
        </Button>
      </div>
    </div>
  );
}
