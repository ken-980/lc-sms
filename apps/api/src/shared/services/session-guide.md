In app.ts, register it before protected routes:

import cookieParser from "cookie-parser";
import { requireValidSession } from "@/shared/middleware/session-security";

app.use(cookieParser());

app.use("/api/admin", requireValidSession, adminRouter);
app.use("/api/departments", requireValidSession, departmentRouter);
app.use("/api/stores", requireValidSession, storesRouter);

---

Login creates the session
In the login controller, after verifying credentials and MFA:
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";

import { createSession } from "@/shared/services/session-store.service";

const sessionId = randomUUID();
const loginIpAddress = request.ip ?? null;

await createSession(sessionId, {
userId: user.id,
username: user.username,
roles: user.roles,
loginIpAddress,
userAgentHash: createHash("sha256")
.update(request.headers["user-agent"] ?? "")
.digest("hex"),
createdAt: new Date().toISOString(),
lastActiveAt: new Date().toISOString(),
mfaVerified: true,
});

response.cookie("sessionId", sessionId, {
httpOnly: true,
sameSite: "lax",
secure: process.env.NODE_ENV === "production",
maxAge: 8 _ 60 _ 60 \* 1000,
});

Audit the IP change properly
Do not put the audit write directly inside the middleware if you want clean separation. Create shared/services/audit.service.ts and call it from the middleware:

ts
await auditService.record({
actorId: session.userId,
actorUsername: session.username,
action: "session.security_violation",
module: "authentication",
recordType: "session",
recordId: sessionId,
ipAddress: requestIp,
userAgent: request.headers["user-agent"] ?? null,
result: "FAILURE",
failureReason: "Session IP address or user agent changed",
});

OWASP recommends recording session creation, renewal, destruction, invalid activity, and critical operations; it also recommends logging source IP, timestamp, event type, result, and user ID for session monitoring.

7. Important design decision
   Your proposed rule—different IP means destroy session and log out—is secure but can be disruptive. A better default for a Commission-wide system is:

Store the login IP in Redis.

On IP change, destroy the current access session.

Return 401 with a clear message.

Write an audit event.

Require the user to sign in again, including MFA for privileged roles.

Do not make IP equality the only proof of identity. Keep the httpOnly session cookie, HTTPS, secure cookie settings, short idle timeout, absolute 8-hour expiry, and server-side authorization. OWASP specifically recommends server-side idle and absolute timeouts, plus explicit logout invalidation.
