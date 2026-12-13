/**
 * @file OneTimeCredentialsDialog.tsx
 * @description Modal displaying newly created user details and temporary password with clipboard copy actions.
 */
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProvisionedCredentials } from "../../types/users.types";

export interface OneTimeCredentialsDialogProps {
  credentials: ProvisionedCredentials | null;
  title?: string;
  onClose: () => void;
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Displays created user summary and temporary password with Copy Password and Copy Credentials Summary buttons.
 */
export function OneTimeCredentialsDialog({
  credentials,
  title = "User Account Created",
  onClose,
}: OneTimeCredentialsDialogProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!credentials) {
      setShowPassword(false);
      setCopiedPassword(false);
      setCopiedSummary(false);
    }
    return () => {
      setShowPassword(false);
      setCopiedPassword(false);
      setCopiedSummary(false);
    };
  }, [credentials]);

  if (!credentials) {
    return null;
  }

  const rolesDisplay =
    credentials.roleCodes && credentials.roleCodes.length > 0
      ? credentials.roleCodes.join(", ")
      : "—";

  const handleCopyPassword = async () => {
    const ok = await copyTextWithFallback(credentials.temporaryPassword);
    if (ok) {
      setCopiedPassword(true);
      window.setTimeout(() => setCopiedPassword(false), 2500);
    }
  };

  const handleCopySummary = async () => {
    const summary = [
      `Full Name: ${credentials.fullName}`,
      `Username: ${credentials.username}`,
      `Email: ${credentials.email}`,
      `Role(s): ${rolesDisplay}`,
      `Temporary Password: ${credentials.temporaryPassword}`,
      `Note: You must change this temporary password and enroll MFA on your first sign-in.`,
    ].join("\n");

    const ok = await copyTextWithFallback(summary);
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2500);
    }
  };

  const handleClose = () => {
    setShowPassword(false);
    setCopiedPassword(false);
    setCopiedSummary(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="one-time-creds-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="border-b border-border pb-3">
          <h2
            id="one-time-creds-title"
            className="text-base font-semibold text-foreground"
          >
            {title}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Share these credentials securely. The user will be required to
            change their temporary password on first login.
          </p>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span>
              Copy these credentials before closing. The temporary password is
              cleared from memory once this modal closes.
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-2.5 rounded-md border border-border bg-background p-3.5 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Full Name</dt>
              <dd className="font-semibold text-foreground">
                {credentials.fullName}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-mono font-semibold text-foreground">
                {credentials.username}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium text-foreground">
                {credentials.email}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Role(s)</dt>
              <dd className="font-mono font-medium text-foreground">
                {rolesDisplay}
              </dd>
            </div>
          </dl>

          <div className="space-y-1.5">
            <Label htmlFor="cred-temp-password">Temporary password</Label>
            <div className="relative flex items-center">
              <Input
                id="cred-temp-password"
                readOnly
                type={showPassword ? "text" : "password"}
                value={credentials.temporaryPassword}
                className="rounded-md bg-muted pr-10 font-mono text-xs"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={
                  showPassword
                    ? "Hide temporary password"
                    : "Show temporary password"
                }
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1 h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyPassword()}
              className="rounded-md text-xs"
            >
              {copiedPassword ? (
                <>
                  <Check
                    aria-hidden="true"
                    className="mr-1.5 h-3.5 w-3.5 text-success"
                  />
                  Copied!
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  Copy password
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopySummary()}
              className="rounded-md text-xs"
            >
              {copiedSummary ? (
                <>
                  <Check
                    aria-hidden="true"
                    className="mr-1.5 h-3.5 w-3.5 text-success"
                  />
                  Copied!
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  Copy credentials summary
                </>
              )}
            </Button>
          </div>

          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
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
