/**
 * @file ReauthModal.tsx
 * @description Mandatory re-authentication dialog required before signing or submitting official documents.
 */

import React, { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiRequest } from "@/lib/api";
import { notify } from "@/components/toast/Notify";

interface ReauthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  description?: string;
}

export const ReauthModal: React.FC<ReauthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title = "Verify Identity to Sign",
  description = "Please re-enter your password to authorize this legally binding store document.",
}) => {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      notify.error({
        title: "Password Required",
        description: "Please enter your account password.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await apiRequest({
        url: "/api/v1/auth/reauthenticate",
        method: "POST",
        data: { password, otp: otp || undefined },
      });
      notify.success({
        title: "Identity Verified",
        description: "Signature authorization granted successfully.",
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      notify.error({
        title: "Authentication Failed",
        description:
          err instanceof ApiError
            ? err.message
            : "Invalid password or verification code.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-card border border-border rounded-md w-full max-w-md p-6 shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">{title}</h3>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="reauth-password">Password</Label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="reauth-password"
                type="password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 rounded-md"
                autoFocus
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="reauth-otp">
              MFA / OTP Code (Optional if MFA disabled)
            </Label>
            <Input
              id="reauth-otp"
              type="text"
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              className="mt-1 rounded-md"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="rounded-md bg-primary text-primary-foreground"
            >
              {isSubmitting ? "Verifying..." : "Authorize & Sign"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
