/*
  Warnings:

  - Changed the type of `code` on the `roles` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/

-- Create the Postgres enum type
CREATE TYPE "UserRoleCode" AS ENUM (
  'SUPER_ADMIN',
  'SYSTEM_ADMIN',
  'DEPARTMENT_HEAD',
  'DEPARTMENT_STAFF',
  'STORE_KEEPER',
  'PROCUREMENT_HEAD',
  'PROCUREMENT_STAFF'
);

-- Convert the existing varchar column to the enum type
ALTER TABLE "roles"
  ALTER COLUMN "code" TYPE "UserRoleCode"
  USING "code"::text::"UserRoleCode";

-- CreateIndex
