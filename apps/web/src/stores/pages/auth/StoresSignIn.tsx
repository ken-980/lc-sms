/**
 * @file StoresSignIn.tsx
 * @description Stores portal login page routing users with pending onboarding steps to `/stores/setup`.
 */
import { useState } from "react";
import { Lock, ShieldCheck, Warehouse } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginStoresUser } from "../../api/stores.auth.api";

export function StoresSignIn() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "unauthorized_role"
      ? "Your account does not have access to the Stores portal."
      : null,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError("Enter your username or email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginStoresUser({ identifier, password });
      setPassword("");

      if (result.requiredSteps.length > 0) {
        navigate("/stores/setup", {
          replace: true,
          state: {
            requiredSteps: result.requiredSteps,
            user: result.user,
          },
        });
        return;
      }

      navigate("/stores/dashboard", { replace: true });
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Sign-in failed. Check your credentials and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6 rounded-md border border-border bg-card p-6 text-card-foreground shadow-xs">
        <div className="space-y-1.5 border-b border-border pb-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase">
            <Warehouse aria-hidden="true" className="h-4 w-4" />
            <span>Lands Commission &bull; Stores Portal</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Sign in to Stores Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Authorized Senior Storekeepers, Storekeepers, and Stock Control
            Officers only.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="stores-identifier">Username or Email</Label>
            <Input
              id="stores-identifier"
              autoComplete="username"
              value={identifier}
              disabled={submitting}
              onChange={(e) => setIdentifier(e.target.value)}
              className="rounded-md"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="stores-password">Password</Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-muted-foreground"
              />
              <Input
                id="stores-password"
                type="password"
                autoComplete="current-password"
                value={password}
                disabled={submitting}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-md pl-8"
                required
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-primary text-primary-foreground"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <div className="flex items-center gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
          <ShieldCheck
            aria-hidden="true"
            className="h-3.5 w-3.5 text-primary"
          />
          <span>
            First-time accounts will be guided through password and MFA setup.
          </span>
        </div>
      </div>
    </div>
  );
}
