/*
  Warnings:

  - The values [PROCUREMENT_HEAD,PROCUREMENT_STAFF] on the enum `UserRoleCode` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "UserRoleCode_new" AS ENUM ('SUPER_ADMIN', 'SYSTEM_ADMIN', 'DEPARTMENT_HEAD', 'DEPARTMENT_STAFF', 'STORE_KEEPER', 'STOCK_CONTROL_OFFICER', 'STORES_APPROVER', 'ACCOUNTS_OFFICER', 'INTERNAL_AUDITOR', 'TECHNICAL_INSPECTOR', 'BOARD_OF_SURVEY_MEMBER');
ALTER TABLE "roles" ALTER COLUMN "code" TYPE "UserRoleCode_new" USING ("code"::text::"UserRoleCode_new");
ALTER TYPE "UserRoleCode" RENAME TO "UserRoleCode_old";
ALTER TYPE "UserRoleCode_new" RENAME TO "UserRoleCode";
DROP TYPE "public"."UserRoleCode_old";
COMMIT;
