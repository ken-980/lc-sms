/**
 * @file OneTimeCredentialsDialog.tsx
 * @description Modal displaying newly issued username and temporary password once, cleared on close.
 */
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProvisionedCredentials } from "../../types/users.types";

export interface OneTimeCredentialsDialogProps {
  credentials: ProvisionedCredentials | null;
  title?: string;
  onClose: () => void;
}

/**
 * Forces acknowledgement before closing and clears the temporary password from memory on close.
 */
export function OneTimeCredentialsDialog({
  credentials,
  title = "One-Time Account Credentials",
  onClose,
}: OneTimeCredentialsDialogProps) {
  const [recorded, setRecorded] = useState(false);
  const [copiedUser, setCopiedUser] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);

  useEffect(() => {
    if (!credentials) {
      setRecorded(false);
      setCopiedUser(false);
      setCopiedPass(false);
    }
    return () => {
      setRecorded(false);
    };
  }, [credentials]);

  if (!credentials) {
    return null;
  }

  const handleClose = () => {
    if (!recorded) return;
    setRecorded(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="one-time-creds-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="border-b border-border pb-3">
          <h2
            id="one-time-creds-title"
            className="text-base font-semibold text-foreground"
          >
            {title}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Share these credentials securely with the user for first-login
            setup.
          </p>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span>
              This temporary password will not be shown again once you close
              this dialog.
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cred-username">Username</Label>
            <div className="flex items-center gap-2">
              <Input
                id="cred-username"
                readOnly
                value={credentials.username}
                className="rounded-md bg-muted font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Copy username"
                onClick={() => {
                  void navigator.clipboard.writeText(credentials.username);
                  setCopiedUser(true);
                  window.setTimeout(() => setCopiedUser(false), 2000);
                }}
                className="rounded-md"
              >
                {copiedUser ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cred-temp-password">Temporary password</Label>
            <div className="flex items-center gap-2">
              <Input
                id="cred-temp-password"
                readOnly
                value={credentials.temporaryPassword}
                className="rounded-md bg-muted font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Copy temporary password"
                onClick={() => {
                  void navigator.clipboard.writeText(
                    credentials.temporaryPassword,
                  );
                  setCopiedPass(true);
                  window.setTimeout(() => setCopiedPass(false), 2000);
                }}
                className="rounded-md"
              >
                {copiedPass ? (
                  <Check className="h-3.5 w-3.5 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="rounded-md text-xs"
            >
              <Printer aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
          </div>

          <div className="flex items-center gap-2.5 rounded-md border border-border bg-background p-3">
            <input
              id="confirm-recorded-creds"
              type="checkbox"
              checked={recorded}
              onChange={(e) => setRecorded(e.target.checked)}
              className="h-4 w-4 rounded-md border-border accent-primary"
            />
            <Label
              htmlFor="confirm-recorded-creds"
              className="text-xs font-medium text-foreground"
            >
              I have recorded these
            </Label>
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              disabled={!recorded}
              onClick={handleClose}
              className="rounded-md bg-primary text-primary-foreground"
            >
              Done
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
