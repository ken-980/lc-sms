/*
  Warnings:

  - Changed the type of `code` on the `roles` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- Convert the enum column back to varchar
ALTER TABLE "roles"
  ALTER COLUMN "code" TYPE VARCHAR(64)
  USING "code"::text;

-- Drop the enum type
DROP TYPE "UserRoleCode";