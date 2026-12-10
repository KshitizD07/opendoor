import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import app from '../src/app.js';
import { bootstrapDb, memoryStore, seedDatabase, SEED_IDS } from '../src/db/index.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { generateAccessToken } from '../src/utils/token.js';

function makeToken(user) {
  return generateAccessToken({
    sub: user.id,
    role: user.role,
    status: user.status,
    scope: user.status === 'pending_verification' ? 'restricted' : 'full',
    hostelIds: [],
    tokenVersion: user.tokenVersion || 1,
    purpose: 'access',
  });
}

test('Task-Backend-04: GatePass Rules, Hostel-Scoped Approvals, QR Version Bump & Guard Scanner', async (t) => {
  await seedDatabase({ force: true });
  await bootstrapDb();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const aarav = await authRepository.findById(SEED_IDS.USERS.STUDENT_AARAV);
    const ishaan = await authRepository.findById(SEED_IDS.USERS.STUDENT_ISHAAN);
    const wardenSunita = await authRepository.findById(SEED_IDS.USERS.WARDEN_SUNITA);
    const wardenMeera = await authRepository.findById(SEED_IDS.USERS.WARDEN_MEERA);
    const guard = await authRepository.findById(SEED_IDS.USERS.GUARD_RAJESH);
    const admin = await authRepository.findById(SEED_IDS.USERS.ADMIN);

    const aaravToken = makeToken(aarav);
    const ishaanToken = makeToken(ishaan);
    const sunitaToken = makeToken(wardenSunita);
    const meeraToken = makeToken(wardenMeera);
    const guardToken = makeToken(guard);
    const adminToken = makeToken(admin);

    await t.test('Rules engine enforces pass-free window unless forced or weekend/after-curfew', async () => {
      // Pick a Wednesday at 12:00 local time (inside 08:00-18:00 pass-free window)
      const wed = new Date(2026, 11, 16, 12, 0, 0);
      const wedReturn = new Date(2026, 11, 16, 16, 0, 0);

      const freeRes = await fetch(`${baseUrl}/api/v1/gatepasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({
          destination: 'City Library',
          reason: 'Reading',
          expectedExitAt: wed.toISOString(),
          expectedReturnAt: wedReturn.toISOString(),
        }),
      });
      assert.equal(freeRes.status, 400);

      // Update weekday rule via admin -> verify PUT /gatepass-rules
      const rulesGet = await fetch(`${baseUrl}/api/v1/gatepass-rules`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(rulesGet.status, 200);

      const rulePut = await fetch(`${baseUrl}/api/v1/gatepass-rules`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          hostelId: null,
          dayClass: 'weekday',
          passFreeFrom: '08:00:00',
          passFreeTo: '18:00:00',
        }),
      });
      assert.equal(rulePut.status, 200);
    });

    await t.test('Full GatePass lifecycle: request -> cross-hostel 403 -> approve -> exit -> extension version bump -> old QR rejected -> entry', async () => {
      // Evening exit (19:30 local -> requires pass)
      const now = new Date();
      const exitAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 19, 30, 0);
      const returnAt = new Date(exitAt.getTime() + 3 * 3600_000);

      const createRes = await fetch(`${baseUrl}/api/v1/gatepasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({
          destination: 'National City Library',
          reason: 'Research symposium',
          expectedExitAt: exitAt.toISOString(),
          expectedReturnAt: returnAt.toISOString(),
          force: true,
        }),
      });
      assert.equal(createRes.status, 201);
      const gpId = (await createRes.json()).data.gatepass.id;

      // Warden alert prefs
      const prefsRes = await fetch(`${baseUrl}/api/v1/warden/alert-prefs`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({ graceMinutes: 45 }),
      });
      assert.equal(prefsRes.status, 200);

      // Warden Meera (Aravalli-C) attempts approving Nilgiri-B pass -> 403
      const forbiddenRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meeraToken}` },
        body: JSON.stringify({ decision: 'approve' }),
      });
      assert.equal(forbiddenRes.status, 403);

      // Warden Sunita (Nilgiri-B) approves -> 200
      const approveRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({ decision: 'approve', note: 'Approved' }),
      });
      assert.equal(approveRes.status, 200);
      const approveJson = await approveRes.json();
      assert.equal(approveJson.data.gatepass.status, 'approved');
      assert.equal(approveJson.data.gatepass.version, 1);

      const qrRes1 = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/qr`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(qrRes1.status, 200);
      const oldQrJwt = (await qrRes1.json()).data.qrToken;

      // Single-live-pass enforcement: creating another pass fails with 409
      const dupPassRes = await fetch(`${baseUrl}/api/v1/gatepasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({
          destination: 'Market',
          reason: 'Snacks',
          expectedExitAt: exitAt.toISOString(),
          expectedReturnAt: returnAt.toISOString(),
          force: true,
        }),
      });
      assert.equal(dupPassRes.status, 409);

      // Guard exit scan (batch sync) -> ALLOW, status becomes active
      const scanTime = new Date(Date.now()).toISOString();
      const scan1Res = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-01',
          scans: [
            {
              clientScanId: 'scan-001',
              gatepassJwt: oldQrJwt,
              direction: 'exit',
              scannedAt: scanTime,
              gateName: 'North Main Gate',
            },
          ],
        }),
      });
      assert.equal(scan1Res.status, 200);
      const scan1Json = await scan1Res.json();
      assert.equal(scan1Json.data.results[0].verdict, 'ALLOW');
      assert.equal(scan1Json.data.results[0].nextGatepassStatus, 'active');

      // Retry same clientScanId -> idempotent deduplication
      const scanRetryRes = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-01',
          scans: [
            {
              clientScanId: 'scan-001',
              gatepassJwt: oldQrJwt,
              direction: 'exit',
              scannedAt: scanTime,
              gateName: 'North Main Gate',
            },
          ],
        }),
      });
      assert.equal(scanRetryRes.status, 200);
      assert.equal((await scanRetryRes.json()).data.results[0].deduplicated, true);

      // Anti-replay: new clientScanId scanning exit again -> DENY + replayFlagged
      const replayRes = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-01',
          scans: [
            {
              clientScanId: 'scan-002-replay',
              gatepassJwt: oldQrJwt,
              direction: 'exit',
              scannedAt: scanTime,
              gateName: 'North Main Gate',
            },
          ],
        }),
      });
      assert.equal(replayRes.status, 200);
      const replayJson = await replayRes.json();
      assert.equal(replayJson.data.results[0].verdict, 'DENY');
      assert.equal(replayJson.data.results[0].replayFlagged, true);

      // Student requests extension -> Warden approves -> version bumps to 2
      const extReqRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/extension`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({
          newReturnAt: new Date(returnAt.getTime() + 2 * 3600_000).toISOString(),
          reason: 'Seminar extended',
        }),
      });
      assert.equal(extReqRes.status, 200);

      const extDecRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/extension/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({ decision: 'approve', note: 'Approved 2h' }),
      });
      assert.equal(extDecRes.status, 200);
      const extDecJson = await extDecRes.json();
      assert.equal(extDecJson.data.gatepass.version, 2);
      const newQrJwt = extDecJson.data.qrToken;

      // Old QR JWT (version 1) must be rejected on entry scan
      const staleEntryRes = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-01',
          scans: [
            {
              clientScanId: 'scan-003-stale',
              gatepassJwt: oldQrJwt,
              direction: 'entry',
              scannedAt: new Date().toISOString(),
              gateName: 'North Main Gate',
            },
          ],
        }),
      });
      assert.equal(staleEntryRes.status, 200);
      const staleEntryJson = await staleEntryRes.json();
      assert.equal(staleEntryJson.data.results[0].verdict, 'DENY');
      assert.equal(staleEntryJson.data.results[0].syncStatus, 'conflict');

      // New QR JWT (version 2) succeeds for entry -> returned
      const validEntryRes = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-01',
          scans: [
            {
              clientScanId: 'scan-004-entry',
              gatepassJwt: newQrJwt,
              direction: 'entry',
              scannedAt: new Date().toISOString(),
              gateName: 'North Main Gate',
            },
          ],
        }),
      });
      assert.equal(validEntryRes.status, 200);
      const validEntryJson = await validEntryRes.json();
      assert.equal(validEntryJson.data.results[0].verdict, 'ALLOW');
      assert.equal(validEntryJson.data.results[0].nextGatepassStatus, 'returned');
    });

    await t.test('Cancelled pass scanned offline -> conflict + warden notification, plus lookup & manual-entry audit', async () => {
      const now = new Date();
      const exitAt = new Date(now.getTime() + 60_000);
      const returnAt = new Date(now.getTime() + 4 * 3600_000);

      // Assign Ishaan to Nilgiri-B for test
      memoryStore.users.get(ishaan.id).hostelId = SEED_IDS.HOSTELS.NILGIRI_B;

      const gpRes = await fetch(`${baseUrl}/api/v1/gatepasses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ishaanToken}` },
        body: JSON.stringify({
          destination: 'Station',
          reason: 'Pickup',
          expectedExitAt: exitAt.toISOString(),
          expectedReturnAt: returnAt.toISOString(),
          force: true,
        }),
      });
      assert.equal(gpRes.status, 201);
      const gpId = (await gpRes.json()).data.gatepass.id;

      const appRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({ decision: 'approve' }),
      });
      const cachedQr = (await appRes.json()).data.qrToken;

      // Student cancels pass
      const cancelRes = await fetch(`${baseUrl}/api/v1/gatepasses/${gpId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ishaanToken}` },
      });
      assert.equal(cancelRes.status, 200);

      // Offline guard scanner syncs scan of cancelled pass -> conflict + warden notified
      const notifsBefore = memoryStore.notifications.length;
      const conflictScanRes = await fetch(`${baseUrl}/api/v1/guard/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          deviceId: 'gate-device-02',
          scans: [
            {
              clientScanId: 'offline-cancel-1',
              gatepassJwt: cachedQr,
              direction: 'exit',
              scannedAt: new Date().toISOString(),
              gateName: 'South Gate',
            },
          ],
        }),
      });
      assert.equal(conflictScanRes.status, 200);
      const conflictJson = await conflictScanRes.json();
      assert.equal(conflictJson.data.results[0].verdict, 'DENY');
      assert.equal(conflictJson.data.results[0].syncStatus, 'conflict');
      assert.ok(memoryStore.notifications.length > notifsBefore);

      // Dead-phone lookup
      const lookupRes = await fetch(`${baseUrl}/api/v1/guard/lookup/2026CS0412`, {
        headers: { Authorization: `Bearer ${guardToken}` },
      });
      assert.equal(lookupRes.status, 200);
      assert.equal((await lookupRes.json()).data.student.rollNumber, '2026CS0412');

      // Manual entry with is_manual_action audit
      const auditBefore = memoryStore.auditLogs.length;
      const manualRes = await fetch(`${baseUrl}/api/v1/guard/manual-entry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({
          rollNumber: '2026CS0412',
          direction: 'entry',
          gateName: 'North Main Gate',
          manualReason: 'Student phone battery dead; ID verified physically',
        }),
      });
      assert.equal(manualRes.status, 201);
      assert.equal((await manualRes.json()).data.manualWardenNotified, true);
      const lastAudit = memoryStore.auditLogs[memoryStore.auditLogs.length - 1];
      assert.equal(memoryStore.auditLogs.length, auditBefore + 1);
      assert.equal(lastAudit.isManualAction, true);

      // Sync status
      const syncStatusRes = await fetch(`${baseUrl}/api/v1/guard/sync-status?deviceId=gate-device-01`, {
        headers: { Authorization: `Bearer ${guardToken}` },
      });
      assert.equal(syncStatusRes.status, 200);
      const syncJson = await syncStatusRes.json();
      assert.ok(syncJson.data.counts.total >= 3);
    });
  } finally {
    server.close();
  }
});
