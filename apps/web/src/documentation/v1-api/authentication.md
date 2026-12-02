# Authentication Documentation

This document explains how authentication works across the LC SMS frontend and API:
login, session creation, staying signed in, session validation, and logout.

It covers the department, procurement, stores, and admin portals. Business features
will be documented separately as they are built.

## Overview

Authentication uses a server-side session stored in Redis. After a successful login,
the API sets an HTTP-only `session-token` cookie in the user's browser.

The frontend does not store or access the raw session token. It only sends the cookie
automatically with API requests and receives the authenticated user data in the API
response.

## Architecture

| Layer                    | Responsibility                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| React Router form/action | Collects credentials, calls the portal-specific login API function, handles success and failure                  |
| Axios API client         | Sends requests with `withCredentials: true`, preserves cookies, and unwraps the standard `{ data }` API response |
| Express controller       | Validates the request, calls the appropriate service, sets or clears cookies, and returns an HTTP response       |
| Authentication service   | Verifies credentials and portal access, creates or deletes Redis sessions, and writes audit records              |
| Redis                    | Stores active sessions and the index of sessions belonging to each user                                          |
| PostgreSQL / Prisma      | Stores users, roles, role assignments, and authentication audit events                                           |

### Frontend responsibilities

Each portal has its own login action and API function:

| Portal      | Sign-in route         | Login action             | API endpoint                          |
| ----------- | --------------------- | ------------------------ | ------------------------------------- |
| Department  | `/department`         | `departmentLoginAction`  | `POST /api/v1/department/auth/login`  |
| Procurement | `/procurement`        | `procurementLoginAction` | `POST /api/v1/procurement/auth/login` |
| Stores      | `/storekeeper`        | `storekeeperLoginAction` | `POST /api/v1/stores/auth/login`      |
| Admin       | [admin sign-in route] | [admin login action]     | [admin login endpoint]                |

The actions are intentionally separate. They may share `apiRequest`, but each portal
owns its own login function, endpoint, success redirect, and error handling.

### Backend responsibilities

The controller should not contain business rules such as password comparison, role
checks, or session creation. It validates the incoming request, delegates to the
service, and formats the response.

The service owns the authentication rules:

- Resolve the supplied identifier to a user.
- Verify the password hash.
- Check that the account is active.
- Check that the user has an active role allowed on the requested portal.
- Create a Redis session on success.
- Record success and failure audit events.
- Delete the Redis session during logout.

## Login flow

The following sequence describes a department login. Procurement, stores, and admin
follow the same pattern with their own endpoints and role checks.

```text
User submits sign-in form
  -> React Router action
  -> Department login API function
  -> Axios POST /api/v1/department/auth/login
  -> Express controller
  -> Department authentication service
  -> Credential and role checks
  -> Redis session created
  -> Set-Cookie: session-token=...
  -> API returns authenticated user
  -> React Router redirects to /department/dashboard
  -> Dashboard requests current session
  -> loadSession reads session-token and loads Redis session
  -> req.user is populated
  -> Dashboard renders
```

### Step-by-step

1. The user opens `/department` and submits the department sign-in form.
2. `departmentLoginAction` collects the identifier and password from the form.
3. The action calls the department login API function.
4. Axios sends `POST /api/v1/department/auth/login` with `withCredentials: true`.
5. If CSRF protection is enabled, the browser sends the `csrf-token` cookie and the
   required CSRF header or form field.
6. The controller validates the request body and calls the department authentication
   service.
7. The service resolves the identifier, verifies the password, checks account status,
   and verifies that the user has an active department portal role.
8. On success, the service creates a Redis session and adds it to the user's session
   index.
9. The controller sets the `session-token` cookie and returns the authenticated user
   payload.
10. The React Router action receives a successful response and redirects to
    `/department/dashboard`.
11. The dashboard requests the current session.
12. `loadSession` reads `session-token`, loads the Redis session, and sets `req.user`.
13. The session endpoint returns the current user and any pending account-setup steps.
14. The dashboard renders.

## Session token model

### Cookie

| Item                                | Value                                           |
| ----------------------------------- | ----------------------------------------------- |
| Cookie name                         | `session-token`                                 |
| Storage location                    | Browser cookie                                  |
| JavaScript access                   | Disabled through `httpOnly`                     |
| Sent with cross-origin API requests | Yes, because Axios uses `withCredentials: true` |
| Cleared on logout                   | Yes                                             |

The cookie should be configured with:

```ts
res.cookie("session-token", token, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax", // confirm the actual configured value
  path: "/",
  maxAge: [session duration],
});
```

`httpOnly` prevents client-side JavaScript from reading the cookie, `secure` restricts
the cookie to HTTPS in production, and `sameSite` controls whether the browser sends
the cookie with cross-site requests. [307][284]

### Redis keys

| Key                               | Purpose                                |
| --------------------------------- | -------------------------------------- |
| `sms:session:<64-character hash>` | Stores the active session data         |
| `sms:user-sessions:<userId>`      | Index of active session IDs for a user |

The session record should include:

- User ID
- Username or email
- Active roles
- Portal or client context, if applicable
- Session creation time
- Session expiry time
- IP address and user agent, if collected
- CSRF or session metadata, if applicable

### Session lookup

`loadSession` performs the following:

1. Reads the `session-token` cookie.
2. Computes or resolves the Redis session key.
3. Loads the session from Redis.
4. Checks that the session has not expired.
5. Checks that the linked user is still active and authorized, according to the
   application's policy.
6. Assigns the resolved user to `req.user`.
7. Allows the request to continue.

If no valid session is found, `req.user` remains undefined and protected endpoints
return an authentication error.

## Staying signed in

A user remains signed in because the browser automatically includes the `session-token`
cookie on subsequent API requests.

```text
Dashboard mounts
  -> Frontend calls session endpoint
  -> Axios includes session-token cookie
  -> loadSession reads cookie
  -> Redis session found
  -> req.user set
  -> API returns current user
  -> Dashboard renders
```

### Session validation outcomes

| Situation                                  | Backend behavior                                    | Frontend behavior                    |
| ------------------------------------------ | --------------------------------------------------- | ------------------------------------ |
| No `session-token` cookie                  | `loadSession` does not set `req.user`               | Redirect to portal sign-in           |
| Cookie exists but Redis session is missing | Return `401`                                        | Redirect to portal sign-in           |
| Redis session has expired                  | Return `401`; remove stale session where applicable | Redirect to portal sign-in           |
| User is inactive                           | Return `401` or forbidden, according to policy      | Redirect or show access-denied state |
| User lacks a role for the requested portal | Return forbidden or `401`, according to policy      | Redirect or show access-denied state |
| Valid session                              | Return `200` with current user                      | Render dashboard                     |

## Logout flow

```text
User clicks Sign out
  -> Frontend calls logout endpoint
  -> Controller reads session-token
  -> Authentication service deletes Redis session
  -> Service removes session ID from user session index
  -> Controller clears session-token cookie
  -> Frontend clears local user state
  -> Frontend redirects to portal sign-in page
```

Logout must perform both cleanup steps:

1. Delete the Redis session.
2. Clear the browser cookie.

Clearing only the cookie is insufficient if the Redis session remains valid, because
a copied or previously captured cookie could still authenticate a request until the
session expires.

## API reference

### Department authentication

| Purpose             | Method | Endpoint                          |
| ------------------- | ------ | --------------------------------- |
| Sign in             | `POST` | `/api/v1/department/auth/login`   |
| Get current session | `GET`  | `/api/v1/department/auth/session` |
| Sign out            | `POST` | `/api/v1/department/auth/logout`  |

### Procurement authentication

| Purpose             | Method | Endpoint                           |
| ------------------- | ------ | ---------------------------------- |
| Sign in             | `POST` | `/api/v1/procurement/auth/login`   |
| Get current session | `GET`  | `/api/v1/procurement/auth/session` |
| Sign out            | `POST` | `/api/v1/procurement/auth/logout`  |

### Stores authentication

| Purpose             | Method | Endpoint                      |
| ------------------- | ------ | ----------------------------- |
| Sign in             | `POST` | `/api/v1/stores/auth/login`   |
| Get current session | `GET`  | `/api/v1/stores/auth/session` |
| Sign out            | `POST` | `/api/v1/stores/auth/logout`  |

### Admin authentication

| Purpose             | Method | Endpoint                     |
| ------------------- | ------ | ---------------------------- |
| Sign in             | `POST` | [admin login endpoint]       |
| Get current session | `GET`  | `/api/v1/admin/auth/session` |
| Sign out            | `POST` | [admin logout endpoint]      |

Confirm the exact logout and session endpoint paths against the route definitions
before publishing this section.

## Error handling and audit trail

Failed login attempts are recorded in the `audit_logs` table.

| Field            | Example                                                |
| ---------------- | ------------------------------------------------------ |
| `action`         | `auth.staff.login`                                     |
| `result`         | `FAILURE`                                              |
| `failure_reason` | `UNKNOWN_USER`, `INVALID_PASSWORD`, or `ROLE_MISMATCH` |
| `created_at`     | Timestamp of the attempt                               |

Common failure reasons:

| Reason                       | Meaning                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `UNKNOWN_USER`               | No user matched the submitted identifier                                           |
| `INVALID_PASSWORD`           | The submitted password did not match the stored hash                               |
| `ROLE_MISMATCH`              | The user exists but does not have an active role permitted on the requested portal |
| `ACCOUNT_PENDING_ACTIVATION` | The user account is not active                                                     |
| `AMBIGUOUS_IDENTIFIER`       | More than one user matched the identifier, if this validation exists               |

To investigate a failed login:

```bash
docker exec -it apps-sms_db-1 psql -U postgres -d myapp -c "
SELECT action, failure_reason, created_at
FROM audit_logs
WHERE action = 'auth.staff.login'
  AND result = 'FAILURE'
ORDER BY created_at DESC
LIMIT 5;
"
```

## Security notes

- Passwords are stored as hashes, never as plaintext.
- Session tokens are stored in Redis, not in the database.
- The session cookie is HTTP-only, so frontend JavaScript cannot read it.
- The frontend uses `withCredentials: true` so the browser sends the session cookie
  with API requests.
- CSRF protection must remain enabled for state-changing authentication endpoints.
- Logout must delete the Redis session as well as clear the cookie.
- Production must use HTTPS so the `secure` cookie attribute is effective.

## Testing the authentication flow

1. Start the API and frontend.
2. Open the portal sign-in page.
3. Submit valid seeded credentials.
4. Confirm that the browser receives a `session-token` cookie.
5. Confirm that the URL changes to the portal dashboard.
6. Refresh the dashboard and confirm the user remains signed in.
7. Inspect the API response from the session endpoint and confirm it returns the
   expected user.
8. Sign out.
9. Confirm that the Redis session is removed and the cookie is cleared.
10. Refresh the dashboard and confirm the user is redirected to sign-in.

## Future work

The following should be documented as they are implemented:

- Password reset
- Email verification
- Multi-factor authentication
- Session revocation from an admin interface
- Refresh-token or sliding-session behavior, if introduced
- Rate limiting and lockout behavior
- Role-based authorization rules for individual business features
