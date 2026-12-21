/**
 * @file Pure costing and non-blocking warning helpers for Stores Receipt Vouchers.
 */

import type { ErrorCodeValue } from "../../../shared/errors/http.errors";

export interface SrvWarning {
  code: Extract<
    ErrorCodeValue,
    "DUPLICATE_INVOICE" | "MISSING_REQUIRED_PHOTO"
  >;
  message: string;
  meta?: Record<string, unknown>;
}
