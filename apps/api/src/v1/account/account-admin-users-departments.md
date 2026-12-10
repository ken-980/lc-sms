# Account, Admin User Management & Department Management API (`v1`)

> Status after **Slice 1**: First-login session flow, TOTP MFA enrolment/login verification, and password change are documented below. Remaining endpoints from Slices 2 and 3 will be appended as they are implemented.

## Session Lifecycle & First-Login Rules

- Cookie name: `session-token` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production).
- **Limited session** (`pendingSteps.length > 0`): TTL **20 minutes** (restarted on each completed step). Only allowed on `GET /admin/auth/session` (or portal session check), `POST */logout`, and the step-specific setup routes below.
- **Full session** (`pendingSteps.length === 0`): TTL **8 hours**.
- **Step order**: `VERIFY_MFA` -> `CHANGE_PASSWORD` -> `ENROL_MFA`. Earlier pending steps block later steps (`403 FORBIDDEN`).
- **Rotation**: Completing a step or changing a password rotates the session (new secret cookie token, old token invalidated immediately, `sessionRef` preserved for audit correlation).

---

## Slice 1 Endpoints

### 1. `POST /api/v1/account/mfa/verify-login`

- **Permission**: Any authenticated user with `VERIFY_MFA` as the first pending step (or full session).
- **Session state**: Limited (`VERIFY_MFA` first) or Full.
- **Request**: `{ "code": "123456" }` OR `{ "recoveryCode": "ABCDE-FGHIJ" }`.
- **Response (`200 OK`)**: `{ "data": { "pendingSteps": [...], "remainingRecoveryCodes"?: number, "warning"?: string } }`. Sets rotated `session-token` cookie.
- **Error codes**: `400 VALIDATION_ERROR` / `BAD_REQUEST`, `401 UNAUTHORIZED` / `INVALID_MFA_CODE` / `ACCOUNT_LOCKED`, `403 FORBIDDEN`.

### 2. `POST /api/v1/account/mfa/enrol/start`

- **Permission**: Any authenticated user (`ENROL_MFA` first when limited; MFA not yet enabled when full).
- **Session state**: Limited (`ENROL_MFA` first) or Full.
- **Response (`200 OK`, `Cache-Control: no-store`)**: `{ "data": { "otpauthUri": "otpauth://totp/...", "manualKey": "BASE32SECRET", "expiresInSeconds": 600 } }`.
- **Error codes**: `401 UNAUTHORIZED`, `403 FORBIDDEN`, `409 MFA_ALREADY_ENROLLED`.

### 3. `POST /api/v1/account/mfa/enrol/verify`

- **Permission**: Any authenticated user (`ENROL_MFA` first when limited; MFA not yet enabled when full).
- **Session state**: Limited (`ENROL_MFA` first) or Full.
- **Request**: `{ "code": "123456" }`.
- **Response (`200 OK`, `Cache-Control: no-store`)**: `{ "data": { "pendingSteps": [...], "recoveryCodes": ["XXXXX-XXXXX", ...] } }`. Sets rotated `session-token` cookie.
- **Error codes**: `400 VALIDATION_ERROR` / `BAD_REQUEST`, `401 UNAUTHORIZED` / `INVALID_MFA_CODE` / `ACCOUNT_LOCKED`, `403 FORBIDDEN`.

### 4. `POST /api/v1/account/password/change`

- **Permission**: Any authenticated user (`CHANGE_PASSWORD` first when limited; or full session).
- **Session state**: Limited (`CHANGE_PASSWORD` first) or Full.
- **Request**: `{ "currentPassword": "...", "newPassword": "...", "confirmPassword": "..." }`.
- **Response (`200 OK`)**: `{ "data": { "pendingSteps": [...], "passwordChangedAt": "ISO-8601", "recoveryCodesRemaining": 10 } }`. Revokes other active sessions and sets rotated `session-token` cookie.
- **Error codes**: `400 VALIDATION_ERROR` / `BAD_REQUEST`, `401 UNAUTHORIZED` / `ACCOUNT_LOCKED`, `403 FORBIDDEN`, `429 TOO_MANY_REQUESTS`.

## Slice 2 Endpoints

GET /api/v1/account/me (Full session) -> fresh DB user DTO + security block.

PATCH /api/v1/account/profile (Full session; recent re-auth required when changing email) -> { fullName?, phone?, email? }; immediate email change noted as a known gap until verification mail is added.

POST /api/v1/account/avatar (Full session) -> PNG/JPEG/WebP <= 1 MB, re-encoded to 256x256 WebP in private storage (STORAGE_LOCAL_DIR), returns { profileImageUrl }.

DELETE /api/v1/account/avatar (Full session) -> removes avatar and clears profileImageUrl.

GET /api/v1/account/avatar/:userId (Full session) -> serves authenticated WebP avatar (or redirects https:// seed URLs).

GET /api/v1/account/sessions (Full session) -> lists active sessions from user index with sessionRef, createdAt, lastActiveAt, ipAddress, device, current.

DELETE /api/v1/account/sessions/:sessionRef (Full session) -> revokes another session by sessionRef (204 No Content).

DELETE /api/v1/account/sessions (Full session) -> revokes all other sessions (200 OK { revokedCount }).

GET /api/v1/account/security-activity (Full session) -> last 20 auth/account audit entries for the user.

POST /api/v1/account/mfa/reenrol/start (Full session + recent re-auth, Cache-Control: no-store) -> starts pending TOTP enrolment without disturbing active MFA until verified.

POST /api/v1/account/mfa/recovery-codes/regenerate (Full session + recent re-auth, Cache-Control: no-store) -> rotates recovery codes and session.

POST /api/v1/account/mfa/disable (Full session + recent re-auth) -> forbidden (403) for SUPER_ADMIN / SYSTEM_ADMIN; disables MFA for non-privileged accounts.
