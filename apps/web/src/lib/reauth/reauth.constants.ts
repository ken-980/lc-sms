/**
 * @file reauth.constants.ts
 * @description Shared re-authentication constants used across portals.
 */
import { API_V1_PREFIX } from "@/lib/api";

/**
 * Re-authentication endpoint path.
 * Note: Prompt/API docs note `/api/v1/auth/reauthenticate` or `/api/v1/admin/auth/reauthenticate`
 * depending on slice; centralizing here keeps all callers aligned.
 */
export const REAUTHENTICATE_ENDPOINT = `${API_V1_PREFIX}/reauth/reauthenticate`;
