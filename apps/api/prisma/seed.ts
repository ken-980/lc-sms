/**
 * @file Phase 1 seed: roles, admin-module permissions, system settings and the
 * bootstrap SUPER_ADMIN. Safe to run more than once (idempotent).
 *
 * - Reference data (roles, permissions, grants, settings) is synced in ONE
 *   transaction and any change to role grants is written to the audit log.
 * - SUPER_ADMIN and SYSTEM_ADMIN grants are fully managed here: stale grants
 *   are revoked, and the seed refuses to grant them any non-administrative
 *   (Stores) permission.
 * - The bootstrap SUPER_ADMIN is created under a database advisory lock so two
 *   concurrent seed runs can never create two.
 * - The SUPER_ADMIN password comes from the environment, is validated, and is
 *   never logged. Remove it from `.env` after the first successful seed.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/shared/security/password.hash";
import { z } from "zod";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { AuditModule } from "../src/shared/audit/audit.types";
import {
  passwordSchema,
  passwordContainsIdentity,
} from "./../src/shared/validation/password";

// ----------------------------------------------------------------------------
// Configuration
// ----------------------------------------------------------------------------

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("Missing required environment variable: DATABASE_URL");
}

if (process.env.NODE_ENV === "production") {
  throw new Error("seed-dev must never run in production.");
}

function loadDevSeedPassword(): string {
  const value = process.env.DEV_SEED_PASSWORD?.trim();
  if (!value || value.length < 8) {
    throw new Error(
      "Set DEV_SEED_PASSWORD (min 8 chars) in your local .env to run the dev seed.",
    );
  }
  return value;
}
const password = loadDevSeedPassword();

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

/**
 * Argon2id parameters. Keep identical to the auth service so that hashes made
 * here and at login/password change have the same strength.
 */

/** Arbitrary constant used as the Postgres advisory lock key for bootstrap. */
const BOOTSTRAP_LOCK_KEY = 727001;

// ----------------------------------------------------------------------------
// Reference data
// ----------------------------------------------------------------------------

const ROLES = [
  {
    code: "SUPER_ADMIN",
    name: "Super Administrator",
    isPrivileged: true,
    description:
      "Manages system, accounts, departments and global configuration. No Stores operations.",
  },
  {
    code: "SYSTEM_ADMIN",
    name: "System Administrator",
    isPrivileged: true,
    description:
      "Manages departmental administration only. No Stores operations.",
  },
  {
    code: "DEPARTMENT_HEAD",
    name: "Department Head",
    isPrivileged: false,
    description:
      "Creates own requisitions; approves Staff requisitions of own department.",
  },
  {
    code: "DEPARTMENT_STAFF",
    name: "Department Staff",
    isPrivileged: false,
    description: "Creates and submits requisitions for own department.",
  },
  {
    code: "STORE_KEEPER",
    name: "Storekeeper",
    isPrivileged: false,
    description:
      "Manages physical Stores operations: receiving, SRV, SIV, issuance.",
  },
  {
    code: "STOCK_CONTROL_OFFICER",
    name: "Stock Control Officer",
    isPrivileged: false,
    description:
      "Maintains stock records, items, suppliers, LPOs; verifies adjustments.",
  },
  {
    code: "STORES_APPROVER",
    name: "Stores Approver",
    isPrivileged: false,
    description: "Independently approves stock adjustments and disposals.",
  },
  {
    code: "ACCOUNTS_OFFICER",
    name: "Accounts Officer",
    isPrivileged: false,
    description:
      "Read-only access to financial and payment-related Stores records.",
  },
  {
    code: "INTERNAL_AUDITOR",
    name: "Internal Auditor",
    isPrivileged: false,
    description:
      "Read-only access to operational and control records and audit trail.",
  },
  {
    code: "TECHNICAL_INSPECTOR",
    name: "Technical Inspector",
    isPrivileged: false,
    description: "Inspects specialised equipment before acceptance.",
  },
  {
    code: "BOARD_OF_SURVEY_MEMBER",
    name: "Board of Survey Member",
    isPrivileged: false,
    description: "Inspects, values and recommends disposal of stock.",
  },
] as const;

/** Resources that belong to the administration module. */
const ADMIN_RESOURCES: ReadonlySet<string> = new Set([
  "user",
  "department",
  "role",
  "audit",
  "settings",
]);

/** `[resource, action, description]`. Stores-module permissions come in later phases. */
const PERMISSIONS: ReadonlyArray<
  readonly [resource: string, action: string, description: string]
> = [
  ["user", "read", "View users"],
  ["user", "create", "Create departmental users (Department Head / Staff)"],
  ["user", "update", "Edit departmental users"],
  ["user", "deactivate", "Deactivate departmental users"],
  ["user", "reset-password", "Reset passwords of departmental users"],
  ["user", "unlock", "Unlock locked accounts"],
  [
    "user",
    "assign-role",
    "Assign departmental roles (DEPARTMENT_HEAD, DEPARTMENT_STAFF). The service must reject any other role.",
  ],
  [
    "user",
    "manage-privileged",
    "Create/edit/deactivate/reset/assign roles for SYSTEM_ADMIN accounts",
  ],
  ["department", "read", "View departments"],
  ["department", "create", "Create departments"],
  ["department", "update", "Edit departments and assign heads"],
  ["department", "deactivate", "Deactivate departments"],
  ["role", "read", "View roles and permissions"],
  ["audit", "read", "View the audit trail"],
  ["settings", "read", "View global system settings"],
  ["settings", "update", "Change global system settings"],
];

/**
 * Builds the `resource:action` key used to identify a permission.
 * @param {string} resource
 * @param {string} action
 * @returns {string}
 */
const key = (resource: string, action: string): string =>
  `${resource}:${action}`;

/** SUPER_ADMIN receives every ADMINISTRATIVE permission, never Stores ones. */
const SUPER_ADMIN_PERMISSIONS: ReadonlySet<string> = new Set(
  PERMISSIONS.filter(([resource]) => ADMIN_RESOURCES.has(resource)).map(
    ([r, a]) => key(r, a),
  ),
);

const SYSTEM_ADMIN_PERMISSIONS: ReadonlySet<string> = new Set([
  key("user", "read"),
  key("user", "create"),
  key("user", "update"),
  key("user", "deactivate"),
  key("user", "reset-password"),
  key("user", "unlock"),
  key("user", "assign-role"),
  key("department", "read"),
  key("department", "create"),
  key("department", "update"),
  key("department", "deactivate"),
  key("role", "read"),
]);

/** Roles whose grants this seed fully manages (grants added AND revoked). */
const MANAGED_GRANTS: Readonly<Record<string, ReadonlySet<string>>> = {
  SUPER_ADMIN: SUPER_ADMIN_PERMISSIONS,
  SYSTEM_ADMIN: SYSTEM_ADMIN_PERMISSIONS,
};

/**
 * Guards the spec rules before anything is written: admin roles never receive
 * Stores permissions, SYSTEM_ADMIN never manages privileged accounts, and every
 * granted key refers to a defined permission.
 *
 * @returns {void}
 * @throws {Error} When a grant breaks a rule.
 */
function assertGrantsAreValid(): void {
  const defined = new Set(PERMISSIONS.map(([r, a]) => key(r, a)));

  for (const [roleCode, keys] of Object.entries(MANAGED_GRANTS)) {
    for (const k of keys) {
      if (!defined.has(k)) {
        throw new Error(`${roleCode} is granted undefined permission "${k}".`);
      }
      if (!ADMIN_RESOURCES.has(k.split(":")[0]!)) {
        throw new Error(
          `${roleCode} must not hold non-administrative permission "${k}" (admin roles have no Stores operations).`,
        );
      }
    }
  }

  if (SYSTEM_ADMIN_PERMISSIONS.has(key("user", "manage-privileged"))) {
    throw new Error("SYSTEM_ADMIN must not hold user:manage-privileged.");
  }
}

// ----------------------------------------------------------------------------
// Bootstrap configuration (validated only when a SUPER_ADMIN must be created)
// ----------------------------------------------------------------------------

const bootstrapSchema = z.object({
  SEED_SUPER_ADMIN_USERNAME: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(64) // matches AuditLog.actorUsername VarChar(64)
    .regex(
      /^[a-z0-9._-]+$/,
      "may contain only letters, digits, '.', '_' and '-'",
    ),
  SEED_SUPER_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  SEED_SUPER_ADMIN_STAFF_ID: z.string().trim().min(1).max(20),
  SEED_SUPER_ADMIN_FULL_NAME: z.string().trim().min(2).max(150),
  SEED_SUPER_ADMIN_PASSWORD: passwordSchema, // trimmed by passwordSchema
});

/**
 * Bootstrap account details, validated.
 * @typedef {object} BootstrapConfig
 * @property {string} username Lower-cased username.
 * @property {string} email Lower-cased email.
 * @property {string} staffId Staff ID.
 * @property {string} fullName Display name.
 * @property {string} password Plaintext password (kept in memory only until hashed).
 */
type BootstrapConfig = {
  username: string;
  email: string;
  staffId: string;
  fullName: string;
  password: string;
};

/**
 * Reads and validates the SUPER_ADMIN bootstrap variables. Error messages list
 * field names and rules only, never the submitted values.
 *
 * @returns {BootstrapConfig}
 * @throws {Error} When a variable is missing or invalid.
 */
function loadBootstrapConfig(): BootstrapConfig {
  const parsed = bootstrapSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Invalid SUPER_ADMIN bootstrap configuration:\n${problems}`,
    );
  }

  const config: BootstrapConfig = {
    username: parsed.data.SEED_SUPER_ADMIN_USERNAME,
    email: parsed.data.SEED_SUPER_ADMIN_EMAIL,
    staffId: parsed.data.SEED_SUPER_ADMIN_STAFF_ID,
    fullName: parsed.data.SEED_SUPER_ADMIN_FULL_NAME,
    password: parsed.data.SEED_SUPER_ADMIN_PASSWORD,
  };

  if (
    passwordContainsIdentity(config.password, {
      username: config.username,
      email: config.email,
      staffId: config.staffId,
    })
  ) {
    throw new Error(
      "SEED_SUPER_ADMIN_PASSWORD must not contain the username, email name or staff ID.",
    );
  }
  return config;
}

// ----------------------------------------------------------------------------
// Seed steps
// ----------------------------------------------------------------------------

/**
 * Syncs roles, permissions, grants and settings in a single transaction, and
 * writes one audit row when anything security-relevant changed.
 *
 * @returns {Promise<string>} The SUPER_ADMIN role ID.
 * @throws {Error} When a rule in {@link assertGrantsAreValid} is broken.
 */
async function syncReferenceData(): Promise<string> {
  assertGrantsAreValid();

  return prisma.$transaction(
    async (tx) => {
      // 1. Roles (flags are fixed at creation; a DB trigger protects them afterwards)
      const existingRoleCodes = new Set(
        (await tx.role.findMany({ select: { code: true } })).map((r) => r.code),
      );
      for (const r of ROLES) {
        await tx.role.upsert({
          where: { code: r.code },
          update: { name: r.name, description: r.description },
          create: {
            ...r,
            isSystem: true,
          },
        });
      }
      const rolesCreated = ROLES.filter(
        (r) => !existingRoleCodes.has(r.code),
      ).map((r) => r.code);

      // 2. Permissions
      const existingPermissionKeys = new Set(
        (
          await tx.permission.findMany({
            select: { resource: true, action: true },
          })
        ).map((p) => key(p.resource, p.action)),
      );
      for (const [resource, action, description] of PERMISSIONS) {
        await tx.permission.upsert({
          where: { resource_action: { resource, action } },
          update: { description },
          create: { resource, action, description },
        });
      }
      const permissionsCreated = PERMISSIONS.map(([r, a]) => key(r, a)).filter(
        (k) => !existingPermissionKeys.has(k),
      );

      // 3. Role -> permission grants for the managed roles (add AND revoke)
      const roleIdByCode = new Map(
        (await tx.role.findMany({ select: { id: true, code: true } })).map(
          (r) => [r.code, r.id],
        ),
      );
      const permissions = await tx.permission.findMany({
        select: { id: true, resource: true, action: true },
      });
      const permissionIdByKey = new Map(
        permissions.map((p) => [key(p.resource, p.action), p.id]),
      );
      const keyByPermissionId = new Map(
        permissions.map((p) => [p.id, key(p.resource, p.action)]),
      );
      const roleCodeById = new Map(
        [...roleIdByCode].map(([code, id]) => [id, code]),
      );

      const managedRoleIds = Object.keys(MANAGED_GRANTS).map((code) => {
        const id = roleIdByCode.get(code as (typeof ROLES)[number]["code"]);
        if (!id) throw new Error(`Role ${code} was not found after upsert.`);
        return id;
      });

      const current = await tx.rolePermission.findMany({
        where: { roleId: { in: managedRoleIds } },
        select: { roleId: true, permissionId: true },
      });
      const currentPairs = new Set(
        current.map((c) => `${c.roleId}|${c.permissionId}`),
      );

      const desired: Array<{ roleId: string; permissionId: string }> = [];
      for (const [code, keys] of Object.entries(MANAGED_GRANTS)) {
        for (const k of keys) {
          desired.push({
            roleId: roleIdByCode.get(code as (typeof ROLES)[number]["code"])!,
            permissionId: permissionIdByKey.get(k)!,
          });
        }
      }
      const desiredPairs = new Set(
        desired.map((d) => `${d.roleId}|${d.permissionId}`),
      );

      const toGrant = desired.filter(
        (d) => !currentPairs.has(`${d.roleId}|${d.permissionId}`),
      );
      const toRevoke = current.filter(
        (c) => !desiredPairs.has(`${c.roleId}|${c.permissionId}`),
      );

      if (toGrant.length > 0) {
        await tx.rolePermission.createMany({
          data: toGrant,
          skipDuplicates: true,
        });
      }
      if (toRevoke.length > 0) {
        await tx.rolePermission.deleteMany({
          where: {
            OR: toRevoke.map((c) => ({
              roleId: c.roleId,
              permissionId: c.permissionId,
            })),
          },
        });
      }

      // 4. System settings (update: {} so re-seeding never overwrites a changed value)
      await tx.systemSetting.upsert({
        where: { key: "max_system_admins" },
        update: {},
        create: {
          key: "max_system_admins",
          value: 2,
          description: "Maximum number of active SYSTEM_ADMIN accounts",
        },
      });

      // 5. Audit any change to roles, permissions or grants
      const label = (g: { roleId: string; permissionId: string }) =>
        `${roleCodeById.get(g.roleId)} -> ${keyByPermissionId.get(g.permissionId)}`;

      if (
        rolesCreated.length ||
        permissionsCreated.length ||
        toGrant.length ||
        toRevoke.length
      ) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            actorUsername: "system",
            action: "system.seed.sync",
            module: AuditModule.SYSTEM,
            recordType: "RolePermission",
            newValues: {
              rolesCreated,
              permissionsCreated,
              granted: toGrant.map(label),
              revoked: toRevoke.map(label),
            },
            result: "SUCCESS",
          },
        });
      }

      return roleIdByCode.get("SUPER_ADMIN")!;
    },
    { timeout: 30_000 },
  );
}

/**
 * Whether an active, non-deleted SUPER_ADMIN already exists.
 *
 * @param {Pick<Prisma.TransactionClient, "userRole">} db Root or transaction client.
 * @returns {Promise<boolean>}
 */
async function superAdminExists(
  db: Pick<Prisma.TransactionClient, "userRole">,
): Promise<boolean> {
  const found = await db.userRole.findFirst({
    where: {
      status: "ACTIVE",
      role: { code: "SUPER_ADMIN" },
      user: { deletedAt: null },
    },
    select: { userId: true },
  });
  return found !== null;
}

/**
 * Creates the bootstrap SUPER_ADMIN if none exists. The existence check is
 * repeated inside the transaction under an advisory lock, so concurrent runs
 * cannot create two.
 *
 * @param {string} superAdminRoleId The SUPER_ADMIN role ID.
 * @returns {Promise<void>}
 * @throws {Error} When the configuration is invalid or an identity clash exists.
 */
async function bootstrapSuperAdmin(superAdminRoleId: string): Promise<void> {
  if (await superAdminExists(prisma)) {
    console.log(
      "SUPER_ADMIN already exists. Reference data synced; user creation skipped.",
    );
    return;
  }

  const config = loadBootstrapConfig();

  // CPU-heavy, so it runs before the transaction opens.
  const passwordHash = await hashPassword(config.password);

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `SELECT pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`,
    );

    if (await superAdminExists(tx)) return false; // another run won the race

    const clash = await tx.user.findFirst({
      where: {
        OR: [
          { username: { equals: config.username, mode: "insensitive" } },
          { email: { equals: config.email, mode: "insensitive" } },
          { staffId: config.staffId },
        ],
      },
      select: { id: true },
    });
    if (clash) {
      throw new Error(
        "A user with this username, email or staff ID already exists but is not a SUPER_ADMIN. Resolve manually.",
      );
    }

    const user = await tx.user.create({
      data: {
        username: config.username,
        email: config.email,
        staffId: config.staffId,
        fullName: config.fullName,
        passwordHash,
        mustChangePassword: true, // forced change on first login
        mfaEnabled: false, // login must force TOTP enrolment before a full session
        status: "ACTIVE",
        departmentId: null,
        createdById: null,
      },
    });

    await tx.userRole.create({
      data: { userId: user.id, roleId: superAdminRoleId, assignedById: null },
    });

    await tx.passwordHistory.create({
      data: { userId: user.id, passwordHash },
    });

    await tx.auditLog.create({
      data: {
        actorId: null,
        actorUsername: "system",
        action: "system.bootstrap",
        module: AuditModule.SYSTEM,
        recordType: "User",
        recordId: user.id,
        newValues: {
          username: config.username,
          email: config.email,
          staffId: config.staffId,
          fullName: config.fullName,
          roles: ["SUPER_ADMIN"],
        }, // never include hashes or passwords
        result: "SUCCESS",
      },
    });

    return true;
  });

  console.log(
    created
      ? `SUPER_ADMIN "${config.username}" created. Password change and MFA enrolment are required at first login. Remove SEED_SUPER_ADMIN_* from your environment now.`
      : "SUPER_ADMIN was created by a concurrent run. Nothing to do.",
  );
}

// ----------------------------------------------------------------------------
// Mock data (all clearly marked DEV / example.test so they are easy to spot)
// ----------------------------------------------------------------------------

const DEPARTMENTS = [
  { code: "DEV-ADM", name: "DEV Administration Division" }, // requesting department
  { code: "DEV-STORES", name: "DEV Stores Unit" }, // stores operations
] as const;

const USERS = [
  {
    username: "dev.adm.head",
    email: "dev.adm.head@lc.hea.com",
    staffId: "DEV-0001",
    profileImageUrl: "https://i.pravatar.cc/300",
    fullName: "Dev Administration Head",
    dept: "DEV-ADM",
    role: "DEPARTMENT_HEAD",
  },
  {
    username: "dev.adm.staff1",
    email: "dev.adm.staff1@lc.hea.com",
    staffId: "DEV-0002",
    fullName: "Dev Administration Staff 1",
    profileImageUrl: "https://i.pravatar.cc/300",

    dept: "DEV-ADM",
    role: "DEPARTMENT_STAFF",
  },
  {
    username: "dev.adm.staff2",
    email: "dev.adm.staff2@lc.hea.com",
    staffId: "DEV-0003",
    fullName: "Dev Administration Staff 2",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-ADM",
    role: "DEPARTMENT_STAFF",
  },
  {
    username: "dev.stores.keeper",
    email: "dev.stores.keeper@lc.hea.com",
    staffId: "DEV-0004",
    fullName: "Dev Storekeeper",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "STORE_KEEPER",
  },
  {
    username: "dev.stores.stockcontrol",
    email: "dev.stores.stockcontrol@lc.hea.com",
    staffId: "DEV-0005",
    fullName: "Dev Stock Control Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "STOCK_CONTROL_OFFICER",
  },
  {
    username: "dev.stores.accounts",
    email: "dev.stores.accounts@lc.hea.com",
    staffId: "DEV-0006",
    fullName: "Dev Accounts Officer",
    profileImageUrl: "https://i.pravatar.cc/300",
    dept: "DEV-STORES",
    role: "ACCOUNTS_OFFICER",
  },
] as const;

async function bootstrapDepartmentAndStoresAccounts(
  devSeedPassword: string,
): Promise<void> {
  // The SUPER_ADMIN is the creator/assigner of all mock records.
  const superAdmin = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      userRoles: { some: { status: "ACTIVE", role: { code: "SUPER_ADMIN" } } },
    },
    select: { id: true },
  });
  if (!superAdmin)
    throw new Error("No SUPER_ADMIN found. Run `pnpm prisma db seed` first.");

  const roles = await prisma.role.findMany({
    select: { id: true, code: true },
  });
  const roleId = (code: string) => {
    const r = roles.find((x) => x.code === code);
    if (!r) throw new Error(`Role ${code} not found. Run the main seed first.`);
    return r.id;
  };

  // 1. Departments (head is set AFTER the head user exists; a DB trigger requires membership)
  const deptIds: Record<string, string> = {};
  for (const d of DEPARTMENTS) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {},
      create: { code: d.code, name: d.name, createdById: superAdmin.id },
    });
    deptIds[d.code] = dept.id;
  }

  // 2. Users + role assignments
  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { staffId: u.staffId },
      update: {
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        profileImageUrl: u.profileImageUrl,
        departmentId: deptIds[u.dept],
      },
      create: {
        username: u.username,
        email: u.email,
        staffId: u.staffId,
        fullName: u.fullName,
        profileImageUrl: u.profileImageUrl,
        passwordHash: await hashPassword(devSeedPassword),
        mustChangePassword: false,
        mfaEnabled: false,
        status: "ACTIVE",
        departmentId: deptIds[u.dept],
        createdById: superAdmin.id,
      },
    });

    console.log(`synced user ${u.username}`);

    const hasRole = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: roleId(u.role), status: "ACTIVE" },
    });
    if (!hasRole) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          roleId: roleId(u.role),
          assignedById: superAdmin.id,
        },
      });
    }

    // 3. Department head link
    if (u.role === "DEPARTMENT_HEAD") {
      await prisma.department.update({
        where: { id: deptIds[u.dept] },
        data: { headId: user.id },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: superAdmin.id,
      action: "dev.seed",
      module: "system",
      recordType: "DevSeed",
      newValues: {
        departments: DEPARTMENTS.map((d) => d.code),
        users: USERS.map((u) => u.username),
      },
      result: "SUCCESS",
    },
  });

  console.log(
    "\nDev accounts ready. All share the password from DEV_SEED_PASSWORD:",
  );
  for (const u of USERS) console.log(`  ${u.username.padEnd(18)} ${u.role}`);
}

/**
 * Seed entry point.
 * @returns {Promise<void>}
 */
async function main(): Promise<void> {
  const superAdminRoleId = await syncReferenceData();
  await bootstrapSuperAdmin(superAdminRoleId);
  await bootstrapDepartmentAndStoresAccounts(password);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1; // process.exit() here would skip the disconnect below
  })
  .finally(() => prisma.$disconnect());
