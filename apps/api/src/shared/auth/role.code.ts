// src/share/auth/role.code.ts

import { USER_ROLE_CODES } from "./role.constants";

export type UserRoleCode = (typeof USER_ROLE_CODES)[number];

export const STORES_OPERATOR_ROLES = [
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
] as const satisfies readonly UserRoleCode[];

export const STORES_COUNTERSIGN_ROLES = [
  "SENIOR_STORE_KEEPER",
] as const satisfies readonly UserRoleCode[];
