/**
 * @file SignatureRequiredAlert.tsx
 * @description Displays actionable guidance when a signing endpoint returns `422 SIGNATURE_IMAGE_REQUIRED`.
 */
import { FileSignature } from "lucide-react";
import { Link } from "react-router";

export interface SignatureRequiredAlertProps {
  message?: string;
  accountProfilePath?: string;
}

/**
 * Directs the user to upload their signature image in My Account before signing documents.
 */
export function SignatureRequiredAlert({
  message = "You must upload an official signature image before signing or approving documents.",
  accountProfilePath = "/department/profile?tab=signature",
}: SignatureRequiredAlertProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning/20 p-3.5 text-xs text-warning-foreground dark:text-warning"
    >
      <div className="flex items-start gap-2.5">
        <FileSignature aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-semibold">Official signature required</p>
          <p className="mt-0.5">{message}</p>
        </div>
      </div>

      <Link
        to={accountProfilePath}
        className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:opacity-90"
      >
        Upload signature in My Account
      </Link>
    </div>
  );
}
