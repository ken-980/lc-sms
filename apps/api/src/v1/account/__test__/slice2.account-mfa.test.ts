/**
 * @file Tests for Slice 2: Ghana phone normalization, local storage provider
 * path containment, and re-authentication window enforcement.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { normalizeGhanaPhone, updateProfileSchema } from "../account.schema";
import { LocalStorageProvider } from "../../../shared/storage/local.storage.provider";
import { requireRecentReauth } from "../../../shared/middleware/reauth.guard";
import * as sessionStore from "../../../shared/services/session.store.service";

describe("Slice 2 account & MFA checks", () => {
  beforeEach(() => {
    delete process.env.SKIP_SIGNING_REAUTH;
    process.env.REAUTH_WINDOW_MINUTES = "5";
    vi.restoreAllMocks();
  });

  it("normalizes Ghana phone numbers to E.164 (+233...)", () => {
    expect(normalizeGhanaPhone("0244123456")).toBe("+233244123456");
    expect(normalizeGhanaPhone("233244123456")).toBe("+233244123456");
    expect(normalizeGhanaPhone("+233 24 412 3456")).toBe("+233244123456");
    expect(normalizeGhanaPhone("")).toBeNull();
    expect(() => updateProfileSchema.parse({ phone: "12345" })).toThrow();
  });

  it("stores and reads private objects safely and blocks traversal outside root", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "lc-sms-storage-"));
    const provider = new LocalStorageProvider(tmpDir);

    const saved = await provider.put(
      "avatars/user-1/abc123.webp",
      Buffer.from("webp-bytes"),
      "image/webp",
    );
    expect(saved.sizeBytes).toBe(10);
    const loaded = await provider.get("avatars/user-1/abc123.webp");
    expect(loaded?.toString()).toBe("webp-bytes");

    await expect(provider.get("../../etc/passwd")).rejects.toThrow(
      "Invalid storage key path",
    );
  });

  it("rejects with REAUTH_REQUIRED when lastReauthAt is missing or stale", async () => {
    vi.spyOn(sessionStore, "getSession").mockResolvedValue({
      userId: "u1",
      username: "admin",
      roles: ["SUPER_ADMIN"],
      email: "admin@lc.gov.gh",
      fullName: "Admin",
      profileImageUrl: null,
      sessionRef: "ref-1",
      loginIpAddress: "127.0.0.1",
      userAgentHash: "hash",
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      lastReauthAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      mfaVerified: true,
      pendingSteps: [],
    });

    const req = {
      user: { id: "u1", sessionId: "ref-1" },
      sessionToken: "secret-token",
    } as never;

    const next = vi.fn();
    await requireRecentReauth(req, {} as never, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0]?.[0] as { status?: number; code?: string };
    expect(err.status).toBe(401);
    expect(err.code).toBe("REAUTH_REQUIRED");
  });
});
