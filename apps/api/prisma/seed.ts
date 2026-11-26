// prisma/seed.ts
// Phase 1 seed: roles, admin-module permissions, system settings, and the
// bootstrap SUPER_ADMIN. Safe to run more than once (idempotent).
//
// The SUPER_ADMIN password comes from an environment variable and is never
// stored in code. Remove it from your .env after the first successful seed.

import 'dotenv/config';
import {PrismaClient} from "../src/generated/prisma/client"
// adjust if you use a custom generator `output` path
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from '@node-rs/argon2';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

// ----------------------------------------------------------------------------
// Reference data
// ----------------------------------------------------------------------------

const ROLES = [
  { code: 'SUPER_ADMIN', name: 'Super Administrator', isPrivileged: true, description: 'Manages system, accounts, departments and global configuration. No Stores operations.' },
  { code: 'SYSTEM_ADMIN', name: 'System Administrator', isPrivileged: true, description: 'Manages departmental administration only. No Stores operations.' },
  { code: 'DEPARTMENT_HEAD', name: 'Department Head', isPrivileged: false, description: 'Creates own requisitions; approves Staff requisitions of own department.' },
  { code: 'DEPARTMENT_STAFF', name: 'Department Staff', isPrivileged: false, description: 'Creates and submits requisitions for own department.' },
  { code: 'STOREKEEPER', name: 'Storekeeper', isPrivileged: false, description: 'Manages physical Stores operations: receiving, SRV, SIV, issuance.' },
  { code: 'STOCK_CONTROL_OFFICER', name: 'Stock Control Officer', isPrivileged: false, description: 'Maintains stock records, items, suppliers, LPOs; verifies adjustments.' },
  { code: 'STORES_APPROVER', name: 'Stores Approver', isPrivileged: false, description: 'Independently approves stock adjustments and disposals.' },
  { code: 'ACCOUNTS_OFFICER', name: 'Accounts Officer', isPrivileged: false, description: 'Read-only access to financial and payment-related Stores records.' },
  { code: 'INTERNAL_AUDITOR', name: 'Internal Auditor', isPrivileged: false, description: 'Read-only access to operational and control records and audit trail.' },
  { code: 'TECHNICAL_INSPECTOR', name: 'Technical Inspector', isPrivileged: false, description: 'Inspects specialised equipment before acceptance.' },
  { code: 'BOARD_OF_SURVEY_MEMBER', name: 'Board of Survey Member', isPrivileged: false, description: 'Inspects, values and recommends disposal of stock.' },
] as const;

// Admin-module permissions only. Stores-module permissions are added in later phases.
const PERMISSIONS: Array<[resource: string, action: string, description: string]> = [
  ['user', 'read', 'View users'],
  ['user', 'create', 'Create departmental users (Department Head / Staff)'],
  ['user', 'update', 'Edit departmental users'],
  ['user', 'deactivate', 'Deactivate departmental users'],
  ['user', 'reset-password', 'Reset passwords of departmental users'],
  ['user', 'unlock', 'Unlock locked accounts'],
  ['user', 'assign-role', 'Assign non-privileged roles'],
  ['user', 'manage-privileged', 'Create/edit/deactivate/reset/assign roles for SYSTEM_ADMIN accounts'],
  ['department', 'read', 'View departments'],
  ['department', 'create', 'Create departments'],
  ['department', 'update', 'Edit departments and assign heads'],
  ['department', 'deactivate', 'Deactivate departments'],
  ['role', 'read', 'View roles and permissions'],
  ['audit', 'read', 'View the audit trail'],
  ['settings', 'read', 'View global system settings'],
  ['settings', 'update', 'Change global system settings'],
];

const key = (r: string, a: string) => `${r}:${a}`;

const SYSTEM_ADMIN_PERMISSIONS = new Set([
  key('user', 'read'), key('user', 'create'), key('user', 'update'),
  key('user', 'deactivate'), key('user', 'reset-password'), key('user', 'unlock'),
  key('user', 'assign-role'),
  key('department', 'read'), key('department', 'create'),
  key('department', 'update'), key('department', 'deactivate'),
  key('role', 'read'),
]);

// SUPER_ADMIN receives every permission above.
// Other roles receive none until their modules are built.

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function required(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

function assertStrongPassword(pw: string) {
  const ok =
    pw.length >= 12 &&
    /[a-z]/.test(pw) &&
    /[A-Z]/.test(pw) &&
    /\d/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw);
  if (!ok) {
    throw new Error(
      'SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters and include upper, lower, number and symbol.',
    );
  }
}

// ----------------------------------------------------------------------------
// Seed
// ----------------------------------------------------------------------------

async function main() {
  // 1. Roles (flags are fixed at creation; the DB trigger protects them afterwards)
  for (const r of ROLES) {
    await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: { ...r, isSystem: true },
    });
  }

  // 2. Permissions
  for (const [resource, action, description] of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      update: { description },
      create: { resource, action, description },
    });
  }

  // 3. Role -> permission mapping
  const roles = await prisma.role.findMany({ select: { id: true, code: true } });
  const perms = await prisma.permission.findMany({ select: { id: true, resource: true, action: true } });
  const roleId = (code: string) => roles.find((r) => r.code === code)!.id;

  const mappings: Array<{ roleId: string; permissionId: string }> = [];
  for (const p of perms) {
    const k = key(p.resource, p.action);
    mappings.push({ roleId: roleId('SUPER_ADMIN'), permissionId: p.id });
    if (SYSTEM_ADMIN_PERMISSIONS.has(k)) {
      mappings.push({ roleId: roleId('SYSTEM_ADMIN'), permissionId: p.id });
    }
  }
  await prisma.rolePermission.createMany({ data: mappings, skipDuplicates: true });

  // 4. System settings (update: {} so re-seeding never overwrites a changed value)
  await prisma.systemSetting.upsert({
    where: { key: 'max_system_admins' },
    update: {},
    create: { key: 'max_system_admins', value: 2, description: 'Maximum number of active SYSTEM_ADMIN accounts' },
  });

  // 5. Bootstrap SUPER_ADMIN
  const existing = await prisma.userRole.findFirst({
    where: { status: 'ACTIVE', role: { code: 'SUPER_ADMIN' }, user: { deletedAt: null } },
  });
  if (existing) {
    console.log('SUPER_ADMIN already exists. Reference data synced; user creation skipped.');
    return;
  }

  const username = required('SEED_SUPER_ADMIN_USERNAME').toLowerCase();
  const email = required('SEED_SUPER_ADMIN_EMAIL').toLowerCase();
  const staffId = required('SEED_SUPER_ADMIN_STAFF_ID');
  const fullName = required('SEED_SUPER_ADMIN_FULL_NAME');
  const password = required('SEED_SUPER_ADMIN_PASSWORD');
  assertStrongPassword(password);

  const clash = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }, { staffId }] },
    select: { id: true },
  });
  if (clash) {
    throw new Error('A user with this username, email or staff ID already exists but is not a SUPER_ADMIN. Resolve manually.');
  }

  // Argon2id (the default algorithm of @node-rs/argon2). Parameters are embedded in the hash.
  const passwordHash = await hash(password, { memoryCost: 65536, timeCost: 3, parallelism: 1 });

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        username,
        email,
        staffId,
        fullName,
        passwordHash,
        mustChangePassword: true, // forced change on first login
        mfaEnabled: false,        // forced TOTP enrolment on first login (app rule)
        status: 'ACTIVE',
        departmentId: null,
        createdById: null,
      },
    });

    await tx.userRole.create({
      data: { userId: user.id, roleId: roleId('SUPER_ADMIN'), assignedById: null },
    });

    await tx.passwordHistory.create({ data: { userId: user.id, passwordHash } });

    await tx.auditLog.create({
      data: {
        actorId: null,
        actorUsername: 'system',
        action: 'system.bootstrap',
        module: 'system',
        recordType: 'User',
        recordId: user.id,
        newValues: { username, email, staffId, fullName, roles: ['SUPER_ADMIN'] }, // never include hashes
        result: 'SUCCESS',
      },
    });
  });

  console.log(`SUPER_ADMIN "${username}" created. Password change and MFA enrolment are required at first login.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());