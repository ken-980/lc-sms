/**
 * @file ReauthContext.tsx
 * @description Coordinates a single re-authentication modal across concurrent REAUTH_REQUIRED errors.
 */
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { ReauthModal } from "./ReauthModal";
import { REAUTHENTICATE_ENDPOINT } from "./reauth.constants";

interface PendingReauthResolver {
  resolve: () => void;
  reject: (err: unknown) => void;
}

export interface ReauthContextValue {
  /** Prompts the user once for re-auth; concurrent callers share the active prompt. */
  promptReauth: (options?: { requireOtp?: boolean }) => Promise<void>;
}

const ReauthContext = createContext<ReauthContextValue | null>(null);

let externalPromptReauth:
  | ((options?: { requireOtp?: boolean }) => Promise<void>)
  | null = null;

/**
 * Internal bridge allowing `requestWithReauth` outside React components to trigger the shared modal.
 */
export function invokeSharedReauth(options?: {
  requireOtp?: boolean;
}): Promise<void> {
  if (!externalPromptReauth) {
    return Promise.reject(
      new ApiError(401, "Re-authentication is required.", {
        code: "REAUTH_REQUIRED",
      }),
    );
  }
  return externalPromptReauth(options);
}

export interface ReauthProviderProps {
  /** Whether the currently signed-in user already has MFA enabled. */
  mfaEnabled?: boolean;
  children: ReactNode;
}

/**
 * Provides shared re-authentication state so multiple concurrent `REAUTH_REQUIRED` responses
 * share one modal prompt.
 */
export function ReauthProvider({
  mfaEnabled = false,
  children,
}: ReauthProviderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [requireOtp, setRequireOtp] = useState(mfaEnabled);
  const waitersRef = useRef<PendingReauthResolver[]>([]);

  const promptReauth = useCallback(
    (options?: { requireOtp?: boolean }) => {
      return new Promise<void>((resolve, reject) => {
        waitersRef.current.push({ resolve, reject });
        setRequireOtp(Boolean(options?.requireOtp ?? mfaEnabled));
        setIsOpen(true);
      });
    },
    [mfaEnabled],
  );

  externalPromptReauth = promptReauth;

  const handleConfirm = useCallback(
    async (credentials: { password: string; otp?: string }) => {
      await apiRequest({
        url: REAUTHENTICATE_ENDPOINT,
        method: "POST",
        data: credentials,
      });

      const waiters = [...waitersRef.current];
      waitersRef.current = [];
      setIsOpen(false);
      waiters.forEach((w) => w.resolve());
    },
    [],
  );

  const handleCancel = useCallback(() => {
    const waiters = [...waitersRef.current];
    waitersRef.current = [];
    setIsOpen(false);
    const cancelError = new ApiError(401, "Re-authentication cancelled.", {
      code: "REAUTH_CANCELLED",
    });
    waiters.forEach((w) => w.reject(cancelError));
  }, []);

  return (
    <ReauthContext.Provider value={{ promptReauth }}>
      {children}
      <ReauthModal
        open={isOpen}
        requireOtp={requireOtp}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </ReauthContext.Provider>
  );
}

/**
 * Hook to access the re-authentication modal trigger.
 */
export function useReauth(): ReauthContextValue {
  const ctx = useContext(ReauthContext);
  if (!ctx) {
    throw new Error("useReauth must be used within a ReauthProvider.");
  }
  return ctx;
}
