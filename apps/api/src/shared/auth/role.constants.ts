// src/share/auth/constants.code.ts

/** All role codes used across the application. */
export const USER_ROLE_CODES = [
  "SUPER_ADMIN",
  "SYSTEM_ADMIN",
  "DEPARTMENT_HEAD",
  "DEPARTMENT_STAFF",
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "STORES_APPROVER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
  "TECHNICAL_INSPECTOR",
  "BOARD_OF_SURVEY_MEMBER",
  "PROCUREMENT_HEAD",
  "PROCUREMENT_STAFF",
  // Add new roles here — no DB migration needed
] as const;

export type UserRoleCode = (typeof USER_ROLE_CODES)[number];

/** Roles allowed to use the admin portal. */
export const ADMIN_ROLE_CODES: UserRoleCode[] = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

/** Roles allowed to use the department portal. */
export const DEPARTMENT_ROLE_CODES: UserRoleCode[] = [
  "DEPARTMENT_HEAD",
  "DEPARTMENT_STAFF",
];

/** Roles allowed to use the procurement portal. */
export const PROCUREMENT_ROLE_CODES: UserRoleCode[] = [
  "PROCUREMENT_HEAD",
  "PROCUREMENT_STAFF",
];

/** Roles allowed to use the store portal. */
/** Roles allowed to use the store portal. */
export const STORE_ROLE_CODES: UserRoleCode[] = [
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
  "STORES_APPROVER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
  "TECHNICAL_INSPECTOR",
  "BOARD_OF_SURVEY_MEMBER",
];
