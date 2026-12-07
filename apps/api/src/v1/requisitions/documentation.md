# API Documentation: Requisitions, SIVs, Items & Stores Workflow

This document provides comprehensive API documentation for the **Lands Commission Stores Management System (LC-SMS)** backend, detailing endpoints, permission scopes, request/response schemas, error codes, and workflow transitions.

---

## 1. Authentication & Common Error Codes

### Standard Error Response Body

Every error response returns a standard JSON structure with a unique request ID for log tracking:

```json
{
  "error": {
    "code": "INVALID_STATUS_TRANSITION",
    "message": "Requisition is not awaiting collection.",
    "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "details": { ... }
  }
}

```

### Common Error Codes

- `UNAUTHORIZED` (`401`): Missing or expired session cookie.
- `REAUTH_REQUIRED` (`401`): Session `lastReauthAt` is older than 5 minutes; re-authentication required before signing documents.
- `FORBIDDEN` (`403`): User lacks the required permission or violates separation-of-duty rules.
- `NOT_FOUND` (`404`): Target resource does not exist or falls outside the user's data scope.
- `CONFLICT` (`409`): State machine transition violation or unique constraint clash.
- `INSUFFICIENT_STOCK` (`409`): Ledger operation blocked due to negative stock balance.

---

## 2. Re-authentication (`POST /api/v1/auth/reauthenticate`)

Verifies user credentials and updates session re-authentication timestamp (`lastReauthAt`) so the user can sign legally binding documents.

- **Permission:** Authenticated user (`session-token` cookie).
- **Request Body:**

```json
{
  "password": "SecurePassword123!",
  "otp": "123456" // Required if MFA is enabled
}
```

- **Response (`200 OK`):**

```json
{
  "success": true,
  "reauthenticatedAt": "2026-12-07T00:00:00.000Z"
}
```

---

## 3. Item Master & Reference Data (`/api/v1/items`)

### Search Active Items (For Requesters)

- **Endpoint:** `GET /api/v1/items/search?q=paper`
- **Permission:** `item:read` (Department Staff, Department Head, Storekeeper)
- **Response (`200 OK`):** Returns items without leaking stock quantities.

```json
{
  "data": [
    {
      "id": "uuid",
      "code": "DEV-STN-0001",
      "name": "A4 Paper (80gsm)",
      "description": "Standard office copy paper",
      "category": { "id": "uuid", "code": "STATIONERY", "name": "Stationery" },
      "unitOfMeasure": {
        "id": "uuid",
        "code": "RM",
        "name": "Ream",
        "allowsDecimals": false
      }
    }
  ]
}
```

### Create Item (Stock Control)

- **Endpoint:** `POST /api/v1/items`
- **Permission:** `item:create` (Stock Control Officer)
- **Request Body:**

```json
{
  "code": "DEV-STN-0007",
  "name": "Sticky Notes (Yellow)",
  "categoryId": "uuid",
  "unitOfMeasureId": "uuid",
  "reorderLevel": 20.0
}
```

---

## 4. Requisitions Workflow (`/api/v1/department/requisitions`)

### Create Draft Requisition

- **Endpoint:** `POST /api/v1/department/requisitions`
- **Permission:** `requisition:create` (Department Staff, Department Head)
- **Request Body:**

```json
{
  "purpose": "Quarterly office stationery restock",
  "requiredDate": "2026-12-25T00:00:00.000Z",
  "items": [
    {
      "itemId": "uuid",
      "quantity": 10,
      "remarks": "Needed for accounts department"
    }
  ]
}
```

### Submit Requisition (Staff)

- **Endpoint:** `POST /api/v1/department/requisitions/:id/submit`
- **Permission:** `requisition:submit`
- **Header / Body Requirement:** Requires recent re-authentication (`lastReauthAt` within 5 mins). Allocates `REQ-GARO-2026-000001` atomically, generates a SHA-256 content signature, and notifies the Department Head.

### Approve Requisition (Department Head)

- **Endpoint:** `POST /api/v1/department/requisitions/:id/approve`
- **Permission:** `requisition:approve-department`
- **Condition:** Head must belong to the same department and cannot be the requester.

### Return Requisition (Department Head)

- **Endpoint:** `POST /api/v1/department/requisitions/:id/return`
- **Permission:** `requisition:approve-department`
- **Request Body:**

```json
{ "note": "Please correct item quantities on line 1." }
```

### Post Requisition to Stores (Department Head)

- **Endpoint:** `POST /api/v1/department/requisitions/:id/post-to-store`
- **Permission:** `requisition:post-to-store`
- **Behavior:** Moves requisition to `PENDING_STORES_VERIFICATION` queue and notifies station storekeepers.

---

## 5. Storekeeper SIV & Issuance (`/api/v1/stores`)

### Start Processing Requisition

- **Endpoint:** `POST /api/v1/stores/requisitions/:id/start-processing`
- **Permission:** `requisition:process` (Storekeeper / Senior Storekeeper)
- **Behavior:** Locks requisition, locks out Head recalls, and creates SIV draft with full-issue default lines.

### Update SIV Line Decision

- **Endpoint:** `PUT /api/v1/stores/siv-items/:id`
- **Permission:** `siv:issue`
- **Request Body:**

```json
{
  "quantityIssued": 8,
  "shortfallReason": "INSUFFICIENT_STOCK",
  "notes": "Partial stock available"
}
```

### Submit / Issue SIV

- **Endpoint:** `POST /api/v1/stores/sivs/:id/submit`
- **Permission:** `siv:issue`
- **Behavior:** Junior storekeepers send SIV to `PENDING_COUNTERSIGNATURE`; Senior storekeepers issue immediately. Stock ledger entries are written, triggering secure database inventory decrements.

---

## 6. Collection Confirmation & Escalations

### Confirm Receipt (Requester)

- **Endpoint:** `POST /api/v1/stores/sivs/:id/confirm-collection`
- **Permission:** Requisition requester with valid re-auth signature. Marks SIV & Requisition as `COLLECTED`.

### On-Behalf Confirmation (Department Head)

- **Endpoint:** `POST /api/v1/stores/sivs/:id/confirm-collection-on-behalf`
- **Permission:** Department Head. Requires mandatory explanation note for unresponsive requesters.

---
