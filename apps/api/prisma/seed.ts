/**
 * @file Production-safe Phase 2 seed: roles, permissions, explicit allowlisted
 * grants, reference data (GARO station, units of measure, settings), and the
 * bootstrap SUPER_ADMIN under a Postgres advisory lock.
 *
 * Safe to run repeatedly (idempotent) in any environment including production.
 * Never logs passwords. Remove `SEED_SUPER_ADMIN_*` from `.env` after initial run.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { AuditModule } from "../src/shared/audit/audit.types";
import { hashPassword } from "../src/shared/security/password.hash";
import {
  passwordContainsIdentity,
  passwordSchema,
} from "../src/shared/validation/password";

// ----------------------------------------------------------------------------
// Configuration
// ----------------------------------------------------------------------------

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("Missing required environment variable: DATABASE_URL");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

/** Arbitrary constant used as the Postgres advisory lock key for bootstrap. */
const BOOTSTRAP_LOCK_KEY = 727001;

// ----------------------------------------------------------------------------
// Reference Data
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
      "Raises own requisitions; approves Staff requisitions of own department and posts them to Stores.",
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
      "Issues stock through SIVs. SIVs need a supervising officer countersignature.",
  },
  {
    code: "SENIOR_STORE_KEEPER",
    name: "Senior Storekeeper (Supervising Officer)",
    isPrivileged: false,
    description:
      "All Storekeeper duties plus countersigning junior Storekeepers' SIVs.",
  },
  {
    code: "STOCK_CONTROL_OFFICER",
    name: "Stock Control Officer",
    isPrivileged: false,
    description: "Maintains item master, ledger folios and opening balances.",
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

type RoleCode = (typeof ROLES)[number]["code"];

/** Resources belonging to the administration module. */
const ADMIN_RESOURCES: ReadonlySet<string> = new Set([
  "user",
  "department",
  "role",
  "audit",
  "settings",
  "station",
]);

/** Explicit non-admin read-only permissions permitted for admin roles. */
const SUPER_ADMIN_OPERATIONAL_ALLOWLIST: ReadonlySet<string> = new Set([
  "requisition:read-all",
  "siv:read",
  "ledger:read",
  "item:read",
]);

const SYSTEM_ADMIN_OPERATIONAL_ALLOWLIST: ReadonlySet<string> = new Set([
  "requisition:read-all",
]);

/** `[resource, action, description]` */
const PERMISSIONS: ReadonlyArray<
  readonly [resource: string, action: string, description: string]
> = [
  // Administration
  ["user", "read", "View users"],
  ["user", "create", "Create departmental users (Department Head / Staff)"],
  ["user", "update", "Edit departmental users"],
  ["user", "deactivate", "Deactivate departmental users"],
  ["user", "reset-password", "Reset passwords of departmental users"],
  ["user", "unlock", "Unlock locked accounts"],
  ["user", "assign-role", "Assign non-privileged roles"],
  [
    "user",
    "manage-privileged",
    "Manage SYSTEM_ADMIN accounts and privileged roles",
  ],
  ["department", "read", "View departments"],
  ["department", "create", "Create departments"],
  ["department", "update", "Edit departments and assign heads"],
  ["department", "deactivate", "Deactivate departments"],
  ["role", "read", "View roles and permissions"],
  ["audit", "read", "View the audit trail"],
  ["settings", "read", "View global system settings"],
  ["settings", "update", "Change global system settings"],
  ["station", "read", "View stations"],
  ["station", "manage", "Create and edit stations"],

  // Requisitions
  ["requisition", "create", "Create requisition drafts for own department"],
  [
    "requisition",
    "submit",
    "Sign and submit own Staff requisition for approval",
  ],
  ["requisition", "read-own", "View own requisitions"],
  ["requisition", "read-department", "View requisitions of own department"],
  [
    "requisition",
    "read-station",
    "View the Stores queue (posted requisitions) of own station",
  ],
  ["requisition", "read-all", "View all requisitions (read-only)"],
  [
    "requisition",
    "approve-department",
    "Approve, return or reject Staff requisitions of own department",
  ],
  [
    "requisition",
    "post-to-store",
    "Post an approved (or own) requisition to Stores",
  ],
  [
    "requisition",
    "recall",
    "Recall a posted requisition before Stores starts processing",
  ],
  ["requisition", "cancel-own", "Cancel own requisition before approval"],
  [
    "requisition",
    "process",
    "Open a posted requisition and decide issue quantities",
  ],
  [
    "requisition",
    "confirm-collection",
    "Confirm receipt of issued items in own account",
  ],
  [
    "requisition",
    "confirm-collection-on-behalf",
    "Confirm collection on behalf of a department member",
  ],

  // Store Issue Vouchers
  ["siv", "issue", "Prepare and issue SIVs"],
  ["siv", "countersign", "Countersign SIVs as supervising officer"],
  ["siv", "read", "View SIVs"],
  ["siv", "print", "Print SIVs"],

  // Stock Receipt Vouchers
  ["srv", "read", "View Stock Receipt Vouchers"],
  ["srv", "create", "Create Stock Receipt Vouchers"],
  ["srv", "verify", "Verify Stock Receipt Vouchers"],
  ["srv", "print", "Print Stock Receipt Vouchers"],

  // Items and Ledger
  ["item", "read", "View items (no quantities)"],
  ["item", "create", "Create items"],
  ["item", "update", "Edit items"],
  ["item-category", "manage", "Manage item categories"],
  ["unit-of-measure", "manage", "Manage units of measure"],
  ["ledger", "read", "View the stores ledger"],
  ["ledger", "manage-books", "Create and manage ledger books"],
  ["ledger", "manage-years", "Manage ledger years"],
  ["ledger", "transfer-article", "Transfer an article between ledger books"],
  ["ledger", "manage-folios", "Create and edit ledger folios"],
  ["ledger", "record-opening-balance", "Record opening balances"],

  // Signatures
  ["signature", "manage-own", "Upload or replace own signature image"],
];

/**
 * Builds the `resource:action` key used to identify a permission.
 * @param {string} resource
 * @param {string} action
 * @returns {string}
 */
const key = (resource: string, action: string): string =>
  `${resource}:${action}`;

const RETIRED_GRANT_KEYS: ReadonlySet<string> = new Set([
  "contract:create",
  "contract:update",
  "contract:read",
  "ledger:manage-folios",
  "ledger:record-opening-balance",
]);

const ADMIN_USER = [
  "user:read",
  "user:create",
  "user:update",
  "user:deactivate",
  "user:reset-password",
  "user:unlock",
  "user:assign-role",
];
const DEPT_ADMIN = [
  "department:read",
  "department:create",
  "department:update",
  "department:deactivate",
];
const STORE_KEEPER_BASE = [
  "srv:create",
  "srv:read",
  "srv:print",
  "requisition:read-station",
  "requisition:process",
  "siv:issue",
  "siv:read",
  "siv:print",
  "ledger:read",
  "item:read",
  "signature:manage-own",
];

/** Explicit role -> permission map. */
const ROLE_PERMISSIONS: Readonly<Partial<Record<RoleCode, readonly string[]>>> =
  {
    SUPER_ADMIN: [
      ...ADMIN_USER,
      "user:manage-privileged",
      ...DEPT_ADMIN,
      "role:read",
      "audit:read",
      "settings:read",
      "settings:update",
      "station:read",
      "station:manage",
      "requisition:read-all",
      "siv:read",
      "ledger:read",
      "item:read",
    ],
    SYSTEM_ADMIN: [
      ...ADMIN_USER,
      ...DEPT_ADMIN,
      "role:read",
      "station:read",
      "requisition:read-all",
    ],
    DEPARTMENT_STAFF: [
      "requisition:create",
      "requisition:submit",
      "requisition:read-own",
      "requisition:cancel-own",
      "requisition:confirm-collection",
      "item:read",
      "signature:manage-own",
    ],
    DEPARTMENT_HEAD: [
      "requisition:create",
      "requisition:read-own",
      "requisition:read-department",
      "requisition:approve-department",
      "requisition:post-to-store",
      "requisition:recall",
      "requisition:cancel-own",
      "requisition:confirm-collection",
      "requisition:confirm-collection-on-behalf",
      "item:read",
      "signature:manage-own",
    ],
    STORE_KEEPER: STORE_KEEPER_BASE,
    SENIOR_STORE_KEEPER: [
      ...STORE_KEEPER_BASE,
      "srv:verify",
      "siv:countersign",
      "ledger:manage-books",
      "ledger:manage-years",
      "ledger:transfer-article",
      "unit-of-measure:manage",
    ],
    STOCK_CONTROL_OFFICER: [
      "srv:read",
      "srv:verify",
      "srv:print",
      "item:read",
      "item:create",
      "item:update",
      "item-category:manage",
      "unit-of-measure:manage",
      "ledger:read",
      "siv:read",
      "signature:manage-own",
    ],
    ACCOUNTS_OFFICER: ["srv:read", "siv:read", "ledger:read", "item:read"],
    INTERNAL_AUDITOR: [
      "requisition:read-all",
      "srv:read",
      "siv:read",
      "ledger:read",
      "item:read",
      "audit:read",
    ],
  };

/** Roles whose grants are strictly synced (added AND revoked) by this seed. */
const FULLY_MANAGED_ROLES: ReadonlySet<RoleCode> = new Set([
  "SUPER_ADMIN",
  "SYSTEM_ADMIN",
]);

const UNITS: ReadonlyArray<
  readonly [code: string, name: string, allowsDecimals: boolean]
> = [
  ["RM", "Ream", false],
  ["PKT", "Packet", false],
  ["BOX", "Box", false],
  ["PC", "Piece", false],
  ["ROLL", "Roll", false],
  ["BTL", "Bottle", false],
  ["CTN", "Carton", false],
  ["SET", "Set", false],
  ["DOZ", "Dozen", false],
  ["LTR", "Litre", true],
  ["KG", "Kilogram", true],
];

// ----------------------------------------------------------------------------
// Security & Separation-of-Duties Invariant Guards
// ----------------------------------------------------------------------------

/**
 * Validates all permission grants against separation-of-duties invariants
 * before writing anything to the database.
 *
 * @returns {void}
 * @throws {Error} When any permission key is undefined or breaks RBAC rules.
 */
function assertGrantsAreValid(): void {
  const defined = new Set(PERMISSIONS.map(([r, a]) => key(r, a)));

  const grantsByRole = new Map<RoleCode, Set<string>>();
  for (const r of ROLES) {
    const keys = new Set(ROLE_PERMISSIONS[r.code] ?? []);
    for (const k of keys) {
      if (!defined.has(k)) {
        throw new Error(`${r.code} is granted undefined permission "${k}".`);
      }
    }
    grantsByRole.set(r.code, keys);
  }

  // 1. Admin allowlist check
  for (const k of grantsByRole.get("SUPER_ADMIN")!) {
    const resource = k.split(":")[0]!;
    if (
      !ADMIN_RESOURCES.has(resource) &&
      !SUPER_ADMIN_OPERATIONAL_ALLOWLIST.has(k)
    ) {
      throw new Error(
        `SUPER_ADMIN must not hold operational permission "${k}".`,
      );
    }
  }

  for (const k of grantsByRole.get("SYSTEM_ADMIN")!) {
    const resource = k.split(":")[0]!;
    if (
      !ADMIN_RESOURCES.has(resource) &&
      !SYSTEM_ADMIN_OPERATIONAL_ALLOWLIST.has(k)
    ) {
      throw new Error(
        `SYSTEM_ADMIN must not hold operational permission "${k}".`,
      );
    }
  }

  // 2. Exclusive Department Head permissions
  const headOnlyPerms = [
    "requisition:approve-department",
    "requisition:post-to-store",
    "requisition:recall",
    "requisition:confirm-collection-on-behalf",
  ];
  for (const perm of headOnlyPerms) {
    for (const [roleCode, keys] of grantsByRole.entries()) {
      if (roleCode !== "DEPARTMENT_HEAD" && keys.has(perm)) {
        throw new Error(
          `Only DEPARTMENT_HEAD may hold "${perm}" (found on ${roleCode}).`,
        );
      }
    }
  }

  // 3. Exclusive Senior Storekeeper countersign permission
  for (const [roleCode, keys] of grantsByRole.entries()) {
    if (roleCode !== "SENIOR_STORE_KEEPER" && keys.has("siv:countersign")) {
      throw new Error(
        `Only SENIOR_STORE_KEEPER may hold "siv:countersign" (found on ${roleCode}).`,
      );
    }
  }

  // 4. Department Staff must hold none of the Head-only permissions
  const staffKeys = grantsByRole.get("DEPARTMENT_STAFF")!;
  for (const perm of headOnlyPerms) {
    if (staffKeys.has(perm)) {
      throw new Error(`DEPARTMENT_STAFF must not hold "${perm}".`);
    }
  }

  // 5. Admins must hold zero mutating operational permissions
  const forbiddenAdminOps = [
    "requisition:create",
    "requisition:submit",
    "requisition:approve-department",
    "requisition:post-to-store",
    "requisition:process",
    "requisition:confirm-collection",
    "siv:issue",
    "siv:countersign",
  ];
  for (const adminRole of ["SUPER_ADMIN", "SYSTEM_ADMIN"] as const) {
    const adminKeys = grantsByRole.get(adminRole)!;
    for (const op of forbiddenAdminOps) {
      if (adminKeys.has(op)) {
        throw new Error(`${adminRole} must not hold "${op}".`);
      }
    }
  }

  // 6. Only SUPER_ADMIN holds user:manage-privileged
  for (const [roleCode, keys] of grantsByRole.entries()) {
    if (roleCode !== "SUPER_ADMIN" && keys.has("user:manage-privileged")) {
      throw new Error(
        `Only SUPER_ADMIN may hold "user:manage-privileged" (found on ${roleCode}).`,
      );
    }
  }
}

// ----------------------------------------------------------------------------
// Bootstrap Configuration (Validated only if SUPER_ADMIN does not exist yet)
// ----------------------------------------------------------------------------

const bootstrapSchema = z.object({
  SEED_SUPER_ADMIN_USERNAME: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(64)
    .regex(
      /^[a-z0-9._-]+$/,
      "may contain only letters, digits, '.', '_' and '-'",
    ),
  SEED_SUPER_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  SEED_SUPER_ADMIN_STAFF_ID: z.string().trim().min(1).max(20),
  SEED_SUPER_ADMIN_FULL_NAME: z.string().trim().min(2).max(150),
  SEED_SUPER_ADMIN_PASSWORD: passwordSchema,
});

type BootstrapConfig = {
  username: string;
  email: string;
  staffId: string;
  fullName: string;
  password: string;
};

/**
 * Reads and validates SUPER_ADMIN bootstrap variables from environment.
 *
 * @returns {BootstrapConfig}
 * @throws {Error} When variables are missing, weak, or contain identity tokens.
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
// Seed Steps
// ----------------------------------------------------------------------------

/**
 * Syncs roles, permissions, role grants, station GARO, units of measure, and
 * system settings inside a single transaction, writing an audit log entry if
 * any security-relevant change occurred.
 *
 * @returns {Promise<string>} The SUPER_ADMIN role ID.
 * @throws {Error} When invariant checks fail.
 */
export async function syncReferenceData(): Promise<string> {
  assertGrantsAreValid();

  return prisma.$transaction(
    async (tx) => {
      // 1. Roles
      const existingRoleCodes = new Set(
        (await tx.role.findMany({ select: { code: true } })).map((r) => r.code),
      );
      for (const r of ROLES) {
        await tx.role.upsert({
          where: { code: r.code },
          update: { name: r.name, description: r.description },
          create: { ...r, isSystem: true },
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

      // 3. Role -> Permission grants
      const roleRows = await tx.role.findMany({
        select: { id: true, code: true },
      });
      const roleIdByCode = new Map(roleRows.map((r) => [r.code, r.id]));
      const roleCodeById = new Map(roleRows.map((r) => [r.id, r.code]));

      const permRows = await tx.permission.findMany({
        select: { id: true, resource: true, action: true },
      });
      const permIdByKey = new Map(
        permRows.map((p) => [key(p.resource, p.action), p.id]),
      );
      const keyByPermId = new Map(
        permRows.map((p) => [p.id, key(p.resource, p.action)]),
      );

      const currentGrants = await tx.rolePermission.findMany({
        select: { roleId: true, permissionId: true },
      });
      const currentPairs = new Set(
        currentGrants.map((c) => `${c.roleId}|${c.permissionId}`),
      );

      const desiredManagedPairs = new Set<string>();
      const toGrant: Array<{ roleId: string; permissionId: string }> = [];

      for (const [code, keys] of Object.entries(ROLE_PERMISSIONS)) {
        const rId = roleIdByCode.get(code)!;
        for (const k of new Set(keys)) {
          const pId = permIdByKey.get(k)!;
          const pair = `${rId}|${pId}`;
          if (FULLY_MANAGED_ROLES.has(code as RoleCode)) {
            desiredManagedPairs.add(pair);
          }
          if (!currentPairs.has(pair)) {
            toGrant.push({ roleId: rId, permissionId: pId });
          }
        }
      }

      // Only revoke stale grants on SUPER_ADMIN & SYSTEM_ADMIN; preserve custom UI edits on other roles
      const managedRoleIds = new Set(
        [...FULLY_MANAGED_ROLES].map((c) => roleIdByCode.get(c)!),
      );
      const toRevoke = currentGrants.filter(
        (c) =>
          (managedRoleIds.has(c.roleId) &&
            !desiredManagedPairs.has(`${c.roleId}|${c.permissionId}`)) ||
          RETIRED_GRANT_KEYS.has(keyByPermId.get(c.permissionId) ?? ""),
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

      // 4. Station GARO
      await tx.station.upsert({
        where: { code: "GARO" },
        update: {},
        create: { code: "GARO", name: "Greater Accra Regional Office" },
      });

      // 5. Units of measure
      for (const [code, name, allowsDecimals] of UNITS) {
        await tx.unitOfMeasure.upsert({
          where: { code },
          update: {},
          create: { code, name, allowsDecimals },
        });
      }

      // 6. System settings (update: {} preserves runtime admin changes)
      const settings: ReadonlyArray<
        readonly [string, string | number, string]
      > = [
        [
          "max_system_admins",
          2,
          "Maximum number of active SYSTEM_ADMIN accounts",
        ],
        [
          "temporary_password_valid_days",
          "7",
          "Number of days a temporary password remains valid",
        ],
        [
          "password_history_count",
          "5",
          "Number of previous passwords that cannot be reused",
        ],
        [
          "max_login_attempts",
          "5",
          "Maximum consecutive failed login attempts before account lockout",
        ],
        [
          "collection_reminder_days",
          1,
          "Days after an SIV is issued before the requester is reminded to confirm collection",
        ],
        [
          "collection_escalation_days",
          3,
          "Days after issue before the Department Head and Stores supervisor are alerted",
        ],
      ];
      for (const [k, value, description] of settings) {
        await tx.systemSetting.upsert({
          where: { key: k },
          update: {},
          create: { key: k, value, description },
        });
      }

      // 7. Audit security-relevant changes
      const label = (g: { roleId: string; permissionId: string }) =>
        `${roleCodeById.get(g.roleId)} -> ${keyByPermId.get(g.permissionId)}`;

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
 * Checks whether an active, non-deleted SUPER_ADMIN already exists.
 *
 * @param {Pick<Prisma.TransactionClient, "userRole">} db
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
 * Creates the bootstrap SUPER_ADMIN under a PostgreSQL advisory lock if none exists.
 *
 * @param {string} superAdminRoleId
 * @returns {Promise<void>}
 * @throws {Error} When environment variables are invalid or identity conflicts exist.
 */
export async function bootstrapSuperAdmin(
  superAdminRoleId: string,
): Promise<void> {
  if (await superAdminExists(prisma)) {
    console.log(
      "SUPER_ADMIN already exists. Reference data synced; user creation skipped.",
    );
    return;
  }

  const config = loadBootstrapConfig();
  const passwordHash = await hashPassword(config.password);

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `SELECT pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`,
    );

    if (await superAdminExists(tx)) return false;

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
        mustChangePassword: true,
        mfaEnabled: false,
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
        },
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

/**
 * Production-safe seed entry point.
 * @returns {Promise<void>}
 */
async function main(): Promise<void> {
  const superAdminRoleId = await syncReferenceData();
  await bootstrapSuperAdmin(superAdminRoleId);
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
