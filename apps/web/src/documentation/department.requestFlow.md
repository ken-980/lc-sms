# Department Requisition & Access Request Flow (`department-request-flow.md`)

This document outlines the end-to-end request lifecycle, Role-Based Access Control (RBAC) enforcement, and separation-of-duties rules for the **Department Portal** (`DEPARTMENT_HEAD` and `DEPARTMENT_STAFF`) across both the React frontend and Express/Prisma backend.

---

## 1. Architectural Overview

Security and workflow rules follow a **Defense-in-Depth** model:

1. **Frontend (UX & Navigation Control):** Filters sidebar navigation and blocks direct route access for unauthorized roles. This improves usability and prevents accidental navigation, **not** security.
2. **Backend Middleware (Portal & Role Gate):** Independently validates the Redis-backed session cookie, ensures account setup (`pendingSteps`) is complete, and verifies portal/role membership before any controller runs.
3. **Backend Service Policy (Resource & Separation of Duties):** Performs live PostgreSQL checks on department membership, record ownership, creator roles, and state machine transitions inside a database transaction.

---

## 2. Role Matrix & Portal Boundaries

A user in the Department portal holds **exclusively one** of two mutually exclusive roles and belongs to **one** active department:

| Role Code                                             | Portal Access   | Requisition Creation & Submission                                                                                        | Requisition Approval / Rejection                                                                    |
| :---------------------------------------------------- | :-------------- | :----------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `DEPARTMENT_STAFF`                                    | `/department/*` | Creates drafts, edits own drafts, submits for departmental approval, cancels before approval.                            | **None.** Cannot view other staff requisitions or access approval endpoints.                        |
| `DEPARTMENT_HEAD`                                     | `/department/*` | Creates own requisitions; upon submission, **bypasses** departmental approval straight to `PENDING_STORES_VERIFICATION`. | Approves, rejects, or returns `DEPARTMENT_STAFF` requisitions **within their own department only**. |
| All Other Roles (`STORE_KEEPER`, `SUPER_ADMIN`, etc.) | **Blocked**     | Denied at router boundary (`403 FORBIDDEN`).                                                                             | Denied at router boundary (`403 FORBIDDEN`).                                                        |

---

## 3. Frontend Request & Guard Flow (`apps/web`)

### A. Authentication & Session Establishment

1. **CSRF Handshake:** On `POST /api/v1/department/auth/login`, the Axios client (`src/lib/api.ts`) checks for the `csrf-token` cookie. If missing, it calls `GET /api/v1/csrf` first and attaches `X-CSRF-Token` with `withCredentials: true`.
2. **Portal Login (`departmentLoginAction`):**
   - Submits credentials to `POST /api/v1/department/auth/login`.
   - If `requiredSteps.length > 0` (e.g., `CHANGE_PASSWORD`, `ENROL_MFA`), redirects to `/department/setup`.
   - Otherwise, redirects to `/department/dashboard`.

### B. Route-Level Session Loader (`departmentSessionLoader`)

Mounted on the parent layout route (`id: "department-root"`):

1. Calls `GET /api/v1/department/auth/session`.
2. **No active session (`user === null`):** Throws `redirect("/department?redirectTo=...")`.
3. **Limited session (`pendingSteps.length > 0`):** Throws `redirect("/department/setup")`.
4. **Wrong portal role:** Checks `hasAnyRole(user, ["DEPARTMENT_HEAD", "DEPARTMENT_STAFF"])`. If false, throws `redirect("/")`.
5. **Valid session:** Exposes `{ user, pendingSteps }` to `DepartmentLayout` and all child routes via `useRouteLoaderData("department-root")`.

### C. Navigation & Sub-Route Role Filtering

- **Sidebar (`getVisibleDepartmentNavItems`):** Filters `DEPARTMENT_SIDEBAR_ITEMS` using `hasAnyRole(user, item.requiredRoles)`. Head-only items (such as `/department/approvals`) are stripped from the DOM for `DEPARTMENT_STAFF`.
- **Direct URL Protection (`<RequireDepartmentRole allowedRoles={["DEPARTMENT_HEAD"]} />`):** Wraps Head-only child routes. If a Staff user manually navigates to `/department/approvals`, the guard reads `"department-root"` loader data and immediately redirects to `/department/dashboard`.

---

## 4. Backend Request & Policy Flow (`apps/api`)

Every request to `/api/v1/department/*` passes through the following pipeline in strict order:

```text
Incoming Request
  │
  ├──► 1. Global Middlewares: requestId() → cookieParser() → verifyCsrfToken → loadSession
  │
  ├──► 2. Public/Session Auth: /api/v1/department/auth/* (login, logout, session)
  │
  ├──► 3. Portal Guard: requireDepartmentAccess
  │       ├─ Missing req.user ─────────────────────────► 401 UNAUTHORIZED
  │       ├─ req.pendingSteps.length > 0 ──────────────► 403 FORBIDDEN (Setup incomplete)
  │       └─ Lacks DEPARTMENT_HEAD / DEPARTMENT_STAFF ─► 403 FORBIDDEN (Wrong portal)
  │
  ├──► 4. Sub-Router Role Guard:
  │       ├─ /heads/*  ──► requireDepartmentRole("DEPARTMENT_HEAD") ──► 403 if Staff
  │       └─ /staffs/* ──► requireDepartmentRole("DEPARTMENT_STAFF", "DEPARTMENT_HEAD")
  │
  ├──► 5. Audit Context & Controller: auditContext(...) → Zod schema.parse()
  │
  └──► 6. Service & Policy Layer (inside prisma.$transaction)
          ├─ resolveActiveDepartmentActor(userId) (Live DB departmentId check)
          ├─ departmentRequisitionPolicy.assert*(actor, requisition)
          ├─ Prisma write + recordFromRequest(..., tx)
          └──► Standardized envelope: sendOk / sendCreated / sendList
```
