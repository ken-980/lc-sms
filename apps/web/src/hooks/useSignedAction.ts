/**
 * @file Wraps React Router's `useFetcher` to intercept `REAUTH_REQUIRED` responses,
 * open `ReauthModal`, and automatically replay the pending signed payload on success.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher, type SubmitOptions } from "react-router";

export interface SignedActionResult {
  ok: boolean;
  intent?: string;
  code?: string;
  error?: string;
  result?: unknown;
}

interface PendingSubmission {
  payload: Record<string, unknown>;
  options?: SubmitOptions;
}

export function useSignedAction<
  T extends SignedActionResult = SignedActionResult,
>(fetcherKey?: string) {
  const fetcher = useFetcher<T>({ key: fetcherKey });
  const [isReauthOpen, setIsReauthOpen] = useState(false);
  const pendingRef = useRef<PendingSubmission | null>(null);

  const submitSigned = useCallback(
    (payload: Record<string, unknown>, options?: SubmitOptions) => {
      pendingRef.current = { payload, options };
      fetcher.submit(payload as any, {
        method: "POST",
        encType: "application/json",
        ...options,
      });
    },
    [fetcher],
  );

  // Intercept REAUTH_REQUIRED returned from the route action
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data) {
      if (!fetcher.data.ok && fetcher.data.code === "REAUTH_REQUIRED") {
        setIsReauthOpen(true);
      } else if (fetcher.data.ok) {
        pendingRef.current = null;
      }
    }
  }, [fetcher.state, fetcher.data]);

  // Called by ReauthModal.onSuccess -> replays the exact payload that triggered reauth
  const handleReauthSuccess = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;

    fetcher.submit(pending.payload as any, {
      method: "POST",
      encType: "application/json",
      ...pending.options,
    });
  }, [fetcher]);

  const handleReauthClose = useCallback(() => {
    setIsReauthOpen(false);
  }, []);

  return {
    fetcher,
    submitSigned,
    isSubmitting: fetcher.state !== "idle",
    reauthModalProps: {
      isOpen: isReauthOpen,
      onClose: handleReauthClose,
      onSuccess: handleReauthSuccess,
    },
  };
}
