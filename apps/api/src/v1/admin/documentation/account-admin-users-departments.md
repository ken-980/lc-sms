## Slice 3 Endpoints to docs/api/account-admin-users-departments.md:

GET /api/v1/admin/departments (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> list departments (?includeInactive=true).

GET /api/v1/admin/departments/:id (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> department detail and active staff.

POST /api/v1/admin/departments (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> creates department (201 Created) with transactional Department audit row.

PATCH /api/v1/admin/departments/:id (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> updates department fields, head assignment, or isActive with transactional diffValues audit row.

GET /api/v1/admin/users (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> paginated/searchable user directory.

GET /api/v1/admin/users/:id (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> user profile, roles, and MFA/lockout status.

POST /api/v1/admin/users (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> provisions user with status = "ACTIVE", mustChangePassword = true, passwordChangedAt, hashed PasswordHistory, active UserRole(s), and User audit row (201 Created).

PATCH /api/v1/admin/users/:id (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> updates user profile/org assignment with diffValues audit row.

PUT /api/v1/admin/users/:id/roles (SUPER_ADMIN, SYSTEM_ADMIN, full session + recent re-auth) -> replaces active roles, audits ROLE_ASSIGN, and revokes existing sessions.

PATCH /api/v1/admin/users/:id/status (SUPER_ADMIN, SYSTEM_ADMIN, full session + recent re-auth) -> sets ACTIVE or SUSPENDED and revokes sessions when suspended.

POST /api/v1/admin/users/:id/password-reset (SUPER_ADMIN, SYSTEM_ADMIN, full session + recent re-auth) -> sets new temporary password with mustChangePassword = true, records PasswordHistory, audits PASSWORD_RESET, and revokes sessions.

POST /api/v1/admin/users/:id/unlock (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> clears failedLoginAttempts, lockedUntil, and Redis MFA failure counters.

POST /api/v1/admin/users/:id/mfa-reset (SUPER_ADMIN, SYSTEM_ADMIN, full session + recent re-auth) -> clears TOTP secret, mfaEnabled = false, recovery codes, and revokes sessions.

POST /api/v1/admin/users/:id/sessions/revoke (SUPER_ADMIN, SYSTEM_ADMIN, full session) -> revokes all active Redis sessions for the target user.
