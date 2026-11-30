/*
  Warnings:

  - You are about to alter the column `staff_id` on the `users` table. The data in that column could be lost. The data in that column will be cast from `VarChar(32)` to `VarChar(20)`.

*/
-- AlterTable
ALTER TABLE "users" ALTER COLUMN "staff_id" SET DATA TYPE VARCHAR(20);
