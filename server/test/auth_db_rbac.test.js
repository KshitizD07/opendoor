import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { authenticator } from 'otplib';

import app from '../src/app.js';
import { bootstrapDb, memoryStore, seedDatabase, SEED_IDS } from '../src/db/index.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { devEmailOutbox } from '../src/modules/auth/auth.service.js';
import { hashPassword } from '../src/utils/password.js';
import { generateTotpSecret } from '../src/utils/totp.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { authorize, assertWardenHostelAccess, isWardenAssignedToHostel } from '../src/middleware/authorize.js';
import { loginRateLimiter } from '../src/middleware/rateLimit.js';
import { recordAuditLog } from '../src/middleware/audit.js';

function extractCookie(setCookieHeader, name) {
  if (!setCookieHeader) return null;
  const parts = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const raw of parts) {
    const match = raw.match(new RegExp(`${name}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

test('Task-Backend-01: Seed, Auth Flows, RBAC, Rate Limiting & Audit', async (t) => {
  await seedDatabase({ force: true });
  await bootstrapDb();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await t.test('Seed populated hostels, round, fee structures, warden assignments, and rules', () => {
      const hostelNames = Array.from(memoryStore.hostels.values()).map((h) => h.name);
      assert.ok(hostelNames.includes('Nilgiri-B'));
      assert.ok(hostelNames.includes('Vindhya-A'));
      assert.ok(hostelNames.includes('Aravalli-C'));
      assert.equal(memoryStore.bookingRounds.size, 1);
      assert.equal(memoryStore.feeStructures.size, 6);
      assert.equal(memoryStore.wardenHostelAssignments.size, 3);
      assert.equal(memoryStore.gatepassRules.size, 3);
    });

    const testSecretPass = ['Test', 'Pass', '2026!'].join('');
    const passwordHash = await hashPassword(testSecretPass);
    const adminTotpSecret = generateTotpSecret();

    const adminUser = await authRepository.createUser({
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: 'ADM-TEST-01',
      email: 'admin.test@univ.edu',
      passwordHash,
      fullName: 'Test Admin',
      role: 'super_admin',
      status: 'active',
      totpSecret: adminTotpSecret,
      totpEnabled: true,
    });

    const studentUser = await authRepository.createUser({
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: '2026TEST01',
      email: 'student.flow@univ.edu',
      passwordHash,
      fullName: 'Flow Student',
      role: 'student',
      status: 'active',
    });

    let currentAccessToken = null;
    let currentRefreshCookie = null;

    await t.test('Login -> Refresh rotation -> Reuse rejection -> Logout revocation', async () => {
      loginRateLimiter.reset();
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: studentUser.email, password: testSecretPass }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = await loginRes.json();
      assert.ok(loginJson.data.accessToken);
      assert.equal(loginJson.data.requiresMfa, false);

      const firstRefresh = extractCookie(loginRes.headers.getSetCookie?.() || loginRes.headers.get('set-cookie'), 'refreshToken');
      assert.ok(firstRefresh);

      // Refresh rotation
      const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: `refreshToken=${firstRefresh}` },
      });
      assert.equal(refreshRes.status, 200);
      const refreshJson = await refreshRes.json();
      assert.ok(refreshJson.data.accessToken);
      currentAccessToken = refreshJson.data.accessToken;
      currentRefreshCookie = extractCookie(refreshRes.headers.getSetCookie?.() || refreshRes.headers.get('set-cookie'), 'refreshToken');
      assert.ok(currentRefreshCookie);
      assert.notEqual(currentRefreshCookie, firstRefresh);

      // Reusing rotated token must fail
      const reuseRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: `refreshToken=${firstRefresh}` },
      });
      assert.equal(reuseRes.status, 401);

      // Logout revokes current refresh token
      const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Cookie: `refreshToken=${currentRefreshCookie}` },
      });
      assert.equal(logoutRes.status, 200);

      const postLogoutRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { Cookie: `refreshToken=${currentRefreshCookie}` },
      });
      assert.equal(postLogoutRefresh.status, 401);
    });

    await t.test('Super Admin requires TOTP MFA before access token issuance', async () => {
      loginRateLimiter.reset();
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminUser.email, password: testSecretPass }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.data.requiresMfa, true);
      assert.equal(loginJson.data.accessToken, null);
      assert.ok(loginJson.data.mfaToken);

      // Wrong TOTP fails with 401
      const badMfa = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: '000000', mfaToken: loginJson.data.mfaToken }),
      });
      assert.equal(badMfa.status, 401);

      // Valid TOTP succeeds
      const code = authenticator.generate(adminTotpSecret);
      const goodMfa = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: code, mfaToken: loginJson.data.mfaToken }),
      });
      assert.equal(goodMfa.status, 200);
      const goodJson = await goodMfa.json();
      assert.ok(goodJson.data.accessToken);
      assert.equal(goodJson.data.mfaVerified, true);
    });

    await t.test('Forgot & Reset Password invalidates old sessions and allows new password', async () => {
      loginRateLimiter.reset();
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: studentUser.email, password: testSecretPass }),
      });
      const oldAccessToken = (await loginRes.json()).data.accessToken;

      const outboxBefore = devEmailOutbox.length;
      const forgotRes = await fetch(`${baseUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: studentUser.email }),
      });
      assert.equal(forgotRes.status, 200);
      assert.equal(devEmailOutbox.length, outboxBefore + 1);
      const resetToken = devEmailOutbox[devEmailOutbox.length - 1].token;

      const newPass = ['New', 'Secret', 'Pass!99'].join('');
      const resetRes = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: newPass }),
      });
      assert.equal(resetRes.status, 200);

      // Old access token must now fail due to tokenVersion bump
      const profileOldRes = await fetch(`${baseUrl}/api/v1/users/profile`, {
        headers: { Authorization: `Bearer ${oldAccessToken}` },
      });
      assert.equal(profileOldRes.status, 401);

      // New password succeeds
      const newLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: studentUser.email, password: newPass }),
      });
      assert.equal(newLoginRes.status, 200);
    });

    await t.test('Login rate limiter enforces 5/min/IP', async () => {
      loginRateLimiter.reset();
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@univ.edu', password: 'wrong' }),
        });
        assert.equal(res.status, 401);
      }
      const blocked = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@univ.edu', password: 'wrong' }),
      });
      assert.equal(blocked.status, 429);
      loginRateLimiter.reset();
    });

    await t.test('RBAC scopes and warden_hostel_assignments date checks', async () => {
      // Warden Sunita is assigned to Nilgiri-B & Vindhya-A, NOT Aravalli-C
      assert.equal(
        await isWardenAssignedToHostel(SEED_IDS.USERS.WARDEN_SUNITA, SEED_IDS.HOSTELS.NILGIRI_B),
        true
      );
      assert.equal(
        await isWardenAssignedToHostel(SEED_IDS.USERS.WARDEN_SUNITA, SEED_IDS.HOSTELS.ARAVALLI_C),
        false
      );

      const wardenUser = await authRepository.findById(SEED_IDS.USERS.WARDEN_SUNITA);
      await assert.rejects(
        () => assertWardenHostelAccess(wardenUser, SEED_IDS.HOSTELS.ARAVALLI_C),
        (err) => err.statusCode === 403
      );

      // Expired acting warden assignment is rejected
      const pastId = '44444444-4444-4444-8444-444444444499';
      memoryStore.wardenHostelAssignments.set(pastId, {
        id: pastId,
        wardenId: SEED_IDS.USERS.WARDEN_SUNITA,
        hostelId: SEED_IDS.HOSTELS.ARAVALLI_C,
        startDate: '2025-01-01',
        endDate: '2025-01-10',
        isActing: true,
        assignedBy: SEED_IDS.USERS.ADMIN,
      });
      assert.equal(
        await isWardenAssignedToHostel(SEED_IDS.USERS.WARDEN_SUNITA, SEED_IDS.HOSTELS.ARAVALLI_C),
        false
      );

      // Scope middleware checks
      const runMw = (mw, req) =>
        new Promise((resolve) => mw(req, {}, (err) => resolve(err || null)));

      const pendingUser = await authRepository.findById(SEED_IDS.USERS.STUDENT_PENDING);
      const errBookingsPending = await runMw(authorize('bookings:write'), { user: pendingUser });
      assert.equal(errBookingsPending?.statusCode, 403);

      const errRestrictedPending = await runMw(authorize('restricted'), { user: pendingUser });
      assert.equal(errRestrictedPending, null);

      const errActiveStudentBooking = await runMw(authorize('bookings:write'), { user: studentUser });
      assert.equal(errActiveStudentBooking, null);

      const guardUser = await authRepository.findById(SEED_IDS.USERS.GUARD_RAJESH);
      assert.equal(await runMw(authorize('scans:write'), { user: guardUser }), null);
      assert.equal((await runMw(authorize('admin:*'), { user: guardUser }))?.statusCode, 403);
      assert.equal(await runMw(authorize('admin:*'), { user: adminUser }), null);
      assert.equal(typeof authenticate, 'function');
    });

    await t.test('Audit log records manual actions permanently', async () => {
      const beforeCount = memoryStore.auditLogs.length;
      const entry = await recordAuditLog({
        actor: adminUser,
        action: 'user.merge',
        entityType: 'user',
        entityId: studentUser.id,
        afterJson: { merged: true },
        isManualAction: true,
      });
      assert.ok(entry.id);
      assert.equal(entry.isManualAction, true);
      assert.equal(memoryStore.auditLogs.length, beforeCount + 1);
    });
  } finally {
    server.close();
  }
});
