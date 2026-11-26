-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING_ACTIVATION');

-- CreateEnum
CREATE TYPE "DepartmentStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "UserRoleStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "AuditResult" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "staff_id" VARCHAR(32) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(32),
    "password_hash" TEXT NOT NULL,
    "password_changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_secret_encrypted" TEXT,
    "mfa_enrolled_at" TIMESTAMP(3),
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING_ACTIVATION',
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "department_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "status" "DepartmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "parent_id" UUID,
    "head_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_privileged" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "resource" VARCHAR(64) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "status" "UserRoleStatus" NOT NULL DEFAULT 'ACTIVE',
    "assigned_by_id" UUID,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "revoked_at" TIMESTAMP(3),
    "revoke_reason" TEXT,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(128) NOT NULL,
    "family_id" UUID NOT NULL,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "last_reauth_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" VARCHAR(100),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mfa_recovery_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "requested_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_history" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "actor_username" VARCHAR(64),
    "action" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "record_type" VARCHAR(50),
    "record_id" VARCHAR(64),
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "session_id" UUID,
    "result" "AuditResult" NOT NULL,
    "failure_reason" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_staff_id_key" ON "users"("staff_id");

-- CreateIndex
CREATE INDEX "users_department_id_status_idx" ON "users"("department_id", "status");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");

-- CreateIndex
CREATE INDEX "users_created_by_id_idx" ON "users"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_head_id_key" ON "departments"("head_id");

-- CreateIndex
CREATE INDEX "departments_status_idx" ON "departments"("status");

-- CreateIndex
CREATE INDEX "departments_parent_id_idx" ON "departments"("parent_id");

-- CreateIndex
CREATE INDEX "departments_deleted_at_idx" ON "departments"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_resource_action_key" ON "permissions"("resource", "action");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE INDEX "user_roles_user_id_status_idx" ON "user_roles"("user_id", "status");

-- CreateIndex
CREATE INDEX "user_roles_role_id_status_idx" ON "user_roles"("role_id", "status");

-- CreateIndex
CREATE INDEX "user_roles_expires_at_idx" ON "user_roles"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "sessions_family_id_idx" ON "sessions"("family_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "mfa_recovery_codes_user_id_idx" ON "mfa_recovery_codes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "password_history_user_id_created_at_idx" ON "password_history"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_module_created_at_idx" ON "audit_logs"("module", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_record_type_record_id_idx" ON "audit_logs"("record_type", "record_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_head_id_fkey" FOREIGN KEY ("head_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_history" ADD CONSTRAINT "password_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- =============================================================================
-- admin_rules.sql  (PHASE 1: identity, RBAC, audit)
--
-- HOW TO USE
--   1. npx prisma migrate dev --create-only --name init_admin
--   2. Open prisma/migrations/<timestamp>_init_admin/migration.sql
--   3. Paste this ENTIRE file at the bottom (after Prisma's CREATE TABLE/INDEX).
--   4. npx prisma migrate dev
--
-- These are a backstop. Keep the same checks in application code so users get
-- friendly errors; Prisma will surface trigger failures as generic DB errors.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. DATA-QUALITY CHECKS
-- -----------------------------------------------------------------------------

-- Case-insensitive uniqueness: force lowercase so Prisma's @unique is enough.
ALTER TABLE users
  ADD CONSTRAINT users_username_lowercase CHECK (username = lower(username)),
  ADD CONSTRAINT users_email_lowercase    CHECK (email = lower(email)),
  ADD CONSTRAINT users_failed_attempts_nonneg CHECK (failed_login_attempts >= 0);

ALTER TABLE departments
  ADD CONSTRAINT departments_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id);

-- A revoked role must carry revocation data, and an active one must not.
ALTER TABLE user_roles
  ADD CONSTRAINT user_roles_revocation_consistent CHECK (
    (status = 'REVOKED' AND revoked_at IS NOT NULL)
    OR (status = 'ACTIVE' AND revoked_at IS NULL)
  ),
  -- Nobody can assign a role to themselves (assigned_by is NULL only for seed).
  ADD CONSTRAINT user_roles_no_self_assignment CHECK (
    assigned_by_id IS NULL OR assigned_by_id <> user_id
  );

ALTER TABLE sessions
  ADD CONSTRAINT sessions_expiry_after_creation CHECK (expires_at > created_at);


-- -----------------------------------------------------------------------------
-- 2. ONE ACTIVE ASSIGNMENT PER (USER, ROLE)
--    Partial unique index so revoked rows are kept as history and a role can
--    be granted again later.
-- -----------------------------------------------------------------------------

CREATE UNIQUE INDEX user_roles_one_active_per_user_role
  ON user_roles (user_id, role_id)
  WHERE status = 'ACTIVE';


-- -----------------------------------------------------------------------------
-- 3. PRIVILEGED-ROLE RULES
--    a) Exactly one SUPER_ADMIN holder.
--    b) At most N SYSTEM_ADMIN holders (system_settings.max_system_admins, default 2).
--    c) SUPER_ADMIN holds no other role.
--    d) SYSTEM_ADMIN may additionally hold ONLY DEPARTMENT_STAFF.
--    e) No operational role may be added to a SUPER_ADMIN; only DEPARTMENT_STAFF
--       may be added to a SYSTEM_ADMIN.
--
--    Counting is by active role ASSIGNMENT on non-deleted users, regardless of
--    the user's status. To free a SYSTEM_ADMIN slot, revoke the role (or
--    soft-delete the user); merely deactivating the account is not enough.
--    An advisory lock serialises concurrent assignments to avoid race conditions.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_privileged_role_rules() RETURNS trigger AS $$
DECLARE
  new_code     text;
  max_admins   int;
  holder_count int;
BEGIN
  IF NEW.status <> 'ACTIVE' THEN
    RETURN NEW;
  END IF;

  SELECT code INTO new_code FROM roles WHERE id = NEW.role_id;

  PERFORM pg_advisory_xact_lock(hashtext('privileged_role_assignment'));

  IF new_code = 'SUPER_ADMIN' THEN
    SELECT count(*) INTO holder_count
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      JOIN users u ON u.id = ur.user_id
     WHERE r.code = 'SUPER_ADMIN' AND ur.status = 'ACTIVE'
       AND u.deleted_at IS NULL AND ur.id <> NEW.id;
    IF holder_count >= 1 THEN
      RAISE EXCEPTION 'Only one active SUPER_ADMIN is allowed' USING ERRCODE = 'check_violation';
    END IF;

    SELECT count(*) INTO holder_count
      FROM user_roles ur
     WHERE ur.user_id = NEW.user_id AND ur.status = 'ACTIVE' AND ur.id <> NEW.id;
    IF holder_count > 0 THEN
      RAISE EXCEPTION 'SUPER_ADMIN cannot hold any other role' USING ERRCODE = 'check_violation';
    END IF;

  ELSIF new_code = 'SYSTEM_ADMIN' THEN
    SELECT COALESCE(
             (SELECT (value #>> '{}')::int FROM system_settings WHERE key = 'max_system_admins'),
             2)
      INTO max_admins;

    SELECT count(*) INTO holder_count
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      JOIN users u ON u.id = ur.user_id
     WHERE r.code = 'SYSTEM_ADMIN' AND ur.status = 'ACTIVE'
       AND u.deleted_at IS NULL AND ur.id <> NEW.id;
    IF holder_count >= max_admins THEN
      RAISE EXCEPTION 'Maximum of % active SYSTEM_ADMIN accounts reached', max_admins
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT count(*) INTO holder_count
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = NEW.user_id AND ur.status = 'ACTIVE' AND ur.id <> NEW.id
       AND r.code <> 'DEPARTMENT_STAFF';
    IF holder_count > 0 THEN
      RAISE EXCEPTION 'SYSTEM_ADMIN may only additionally hold DEPARTMENT_STAFF'
        USING ERRCODE = 'check_violation';
    END IF;

  ELSE
    -- Any other role being added: make sure the user is not an admin.
    IF EXISTS (
      SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = NEW.user_id AND ur.status = 'ACTIVE' AND r.code = 'SUPER_ADMIN'
    ) THEN
      RAISE EXCEPTION 'SUPER_ADMIN cannot hold other roles' USING ERRCODE = 'check_violation';
    END IF;

    IF new_code <> 'DEPARTMENT_STAFF' AND EXISTS (
      SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = NEW.user_id AND ur.status = 'ACTIVE' AND r.code = 'SYSTEM_ADMIN'
    ) THEN
      RAISE EXCEPTION 'SYSTEM_ADMIN may only additionally hold DEPARTMENT_STAFF'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_user_roles_privileged_rules
  BEFORE INSERT OR UPDATE OF status, role_id, user_id ON user_roles
  FOR EACH ROW EXECUTE FUNCTION enforce_privileged_role_rules();


-- -----------------------------------------------------------------------------
-- 4. SYSTEM ROLES ARE PROTECTED
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_system_roles() RETURNS trigger AS $$
BEGIN
  IF OLD.is_system THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'System role % cannot be deleted', OLD.code USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.code <> OLD.code OR NEW.is_system = false OR NEW.is_privileged <> OLD.is_privileged THEN
      RAISE EXCEPTION 'System role % cannot be re-coded or have its flags changed', OLD.code
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_roles_protect_system
  BEFORE UPDATE OR DELETE ON roles
  FOR EACH ROW EXECUTE FUNCTION protect_system_roles();


-- -----------------------------------------------------------------------------
-- 5. DEPARTMENT HEAD MUST BELONG TO THAT DEPARTMENT
--    Create the department first, add the user, then set head_id.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_department_head_membership() RETURNS trigger AS $$
BEGIN
  IF NEW.head_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM users WHERE id = NEW.head_id AND department_id = NEW.id AND deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Department head must be an existing member of the department'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_departments_head_membership
  BEFORE INSERT OR UPDATE OF head_id ON departments
  FOR EACH ROW EXECUTE FUNCTION enforce_department_head_membership();


-- -----------------------------------------------------------------------------
-- 6. APPEND-ONLY AUDIT LOG
--    Blocks UPDATE, DELETE and TRUNCATE for every role, including the owner.
--    (prisma migrate reset drops the tables, so local resets still work.)
--    Phase 2+ will reuse prevent_modification() for stock_ledger and
--    bin_card_entries.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION prevent_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_audit_logs_no_truncate
  BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_modification();


-- -----------------------------------------------------------------------------
-- 7. LEAST-PRIVILEGE DATABASE ROLE (TEMPLATE; run once per environment by a DBA)
--    Not executed here because the role/db names are environment-specific.
--    Use two DB users: one for migrations (owner), one for the running app.
--
--    CREATE ROLE lands_app LOGIN PASSWORD '<from secrets manager>';
--    GRANT CONNECT ON DATABASE <db_name> TO lands_app;
--    GRANT USAGE ON SCHEMA public TO lands_app;
--    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lands_app;
--    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lands_app;
--    REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM lands_app;
--    ALTER DEFAULT PRIVILEGES IN SCHEMA public
--      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO lands_app;
--
--    Point DATABASE_URL (app) at lands_app, and a separate DIRECT/MIGRATE URL at
--    the owner. Only run `prisma migrate deploy` with the owner credentials.
-- -----------------------------------------------------------------------------