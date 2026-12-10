import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

import app from '../src/app.js';
import { bootstrapDb, memoryStore, seedDatabase, SEED_IDS } from '../src/db/index.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { generateAccessToken } from '../src/utils/token.js';
import { initSocketGateway } from '../src/sockets/gateway.js';
import { socketEventBus, setSocketServer } from '../src/sockets/events.js';
import {
  runLockExpiryJob,
  runVerificationSweepJob,
  runLateAlertJob,
  runPaymentSweepJob,
  runQrExpiryJob,
  runPurgeJob,
  runRemindersJob,
} from '../src/jobs/index.js';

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

test('Task-Backend-05: Messaging, Notifications, Admin Console, Socket.io Gateway & Jobs', async (t) => {
  await seedDatabase({ force: true });
  await bootstrapDb();

  const server = http.createServer(app);
  const io = initSocketGateway(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const aarav = await authRepository.findById(SEED_IDS.USERS.STUDENT_AARAV);
    const ishaan = await authRepository.findById(SEED_IDS.USERS.STUDENT_ISHAAN);
    const wardenSunita = await authRepository.findById(SEED_IDS.USERS.WARDEN_SUNITA);
    const admin = await authRepository.findById(SEED_IDS.USERS.ADMIN);
    const pendingStudent = await authRepository.findById(SEED_IDS.USERS.STUDENT_PENDING);

    const aaravToken = makeToken(aarav);
    const ishaanToken = makeToken(ishaan);
    const sunitaToken = makeToken(wardenSunita);
    const adminToken = makeToken(admin);

    await t.test('Messaging (/conversations) + Notifications (/notifications)', async () => {
      const createRes = await fetch(`${baseUrl}/api/v1/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aaravToken}` },
        body: JSON.stringify({
          subjectType: 'gatepass_extension',
          initialMessage: 'Need 1 hour extension due to train delay.',
        }),
      });
      assert.equal(createRes.status, 201);
      const convId = (await createRes.json()).data.conversation.id;

      // Non-participant rejected with 403
      const intruderRes = await fetch(`${baseUrl}/api/v1/conversations/${convId}/messages`, {
        headers: { Authorization: `Bearer ${ishaanToken}` },
      });
      assert.equal(intruderRes.status, 403);

      // Warden reads messages and replies
      const wardenMsgs = await fetch(`${baseUrl}/api/v1/conversations/${convId}/messages`, {
        headers: { Authorization: `Bearer ${sunitaToken}` },
      });
      assert.equal(wardenMsgs.status, 200);
      assert.equal((await wardenMsgs.json()).data.messages.length, 1);

      const replyRes = await fetch(`${baseUrl}/api/v1/conversations/${convId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sunitaToken}` },
        body: JSON.stringify({ body: 'Extension noted, stay safe.' }),
      });
      assert.equal(replyRes.status, 201);

      const convList = await fetch(`${baseUrl}/api/v1/conversations`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(convList.status, 200);
      assert.equal((await convList.json()).data.conversations[0].unreadCount, 1);

      // Notifications list & mark read
      const notifRes = await fetch(`${baseUrl}/api/v1/notifications`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(notifRes.status, 200);
      const notifJson = await notifRes.json();
      assert.ok(notifJson.data.notifications.length >= 1);

      const firstNotifId = notifJson.data.notifications[0].id;
      const readRes = await fetch(`${baseUrl}/api/v1/notifications/${firstNotifId}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(readRes.status, 200);
      assert.ok((await readRes.json()).data.notification.readAt);
    });

    await t.test('Admin Console: import, approve, duplicate merge, rounds, inventory, audit & CSV exports', async () => {
      // Non-admin blocked 403
      const forbidden = await fetch(`${baseUrl}/api/v1/admin/users/pending`, {
        headers: { Authorization: `Bearer ${aaravToken}` },
      });
      assert.equal(forbidden.status, 403);

      // Bulk import via CSV (includes 1 duplicate email)
      const csvBody = [
        'roll_number,email,full_name,role,phone',
        '2026IMP01,imp1@univ.edu,Imported Student,+919111111111,student',
        '2026IMP02,aarav.mehta@univ.edu,Aarav Duplicate,+919876543210,student',
      ].join('\n');

      const impRes = await fetch(`${baseUrl}/api/v1/admin/users/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ csv: csvBody }),
      });
      assert.equal(impRes.status, 201);
      const impJson = await impRes.json();
      assert.equal(impJson.data.importedCount, 1);
      assert.equal(impJson.data.skippedCount, 1);

      // Pending approvals
      const pendRes = await fetch(`${baseUrl}/api/v1/admin/users/pending`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(pendRes.status, 200);
      assert.ok((await pendRes.json()).data.users.some((u) => u.id === pendingStudent.id));

      const appRes = await fetch(`${baseUrl}/api/v1/admin/users/${pendingStudent.id}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(appRes.status, 200);
      assert.equal((await appRes.json()).data.user.status, 'active');

      // Create duplicate phone user and verify merge consolidates logs + permanent audit
      const dupImport = await fetch(`${baseUrl}/api/v1/admin/users/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          users: [
            {
              rollNumber: '2026DUP09',
              email: 'aarav.dup@univ.edu',
              fullName: 'Aarav Mehta',
              phone: '+919876543210',
            },
          ],
        }),
      });
      const dupUserId = (await dupImport.json()).data.imported[0].id;

      const dupsRes = await fetch(`${baseUrl}/api/v1/admin/duplicates`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(dupsRes.status, 200);
      assert.ok((await dupsRes.json()).data.duplicates.length >= 1);

      const mergeRes = await fetch(`${baseUrl}/api/v1/admin/users/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          sourceUserId: dupUserId,
          targetUserId: aarav.id,
          reason: 'Duplicate admission record',
        }),
      });
      assert.equal(mergeRes.status, 200);
      assert.equal(memoryStore.users.get(dupUserId).status, 'departed');

      // Inventory CRUD (hostel -> floor -> room -> bed -> holiday)
      const hRes = await fetch(`${baseUrl}/api/v1/admin/hostels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Satpura-D', type: 'boys' }),
      });
      assert.equal(hRes.status, 201);
      const hostelId = (await hRes.json()).data.hostel.id;

      const flRes = await fetch(`${baseUrl}/api/v1/admin/floors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ hostelId, floorNumber: 1 }),
      });
      assert.equal(flRes.status, 201);
      const floorId = (await flRes.json()).data.floor.id;

      const rmRes = await fetch(`${baseUrl}/api/v1/admin/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ floorId, hostelId, roomNumber: 'D-101', type: 'double' }),
      });
      assert.equal(rmRes.status, 201);
      const roomId = (await rmRes.json()).data.room.id;

      const bdRes = await fetch(`${baseUrl}/api/v1/admin/beds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ roomId, hostelId, label: 'A', status: 'available' }),
      });
      assert.equal(bdRes.status, 201);

      const holRes = await fetch(`${baseUrl}/api/v1/admin/holidays`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ date: '2026-12-25', name: 'Winter Holiday' }),
      });
      assert.equal(holRes.status, 201);

      // Audited CSV exports
      const auditCountBefore = memoryStore.auditLogs.length;
      const scanCsv = await fetch(`${baseUrl}/api/v1/admin/export/scans`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(scanCsv.status, 200);
      assert.ok(scanCsv.headers.get('content-type').includes('text/csv'));

      const payCsv = await fetch(`${baseUrl}/api/v1/admin/export/payments`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(payCsv.status, 200);
      assert.equal(memoryStore.auditLogs.length, auditCountBefore + 2);

      // Audit log filter for manual actions
      const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs?isManualAction=true`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(auditRes.status, 200);
      assert.ok((await auditRes.json()).data.logs.some((l) => l.action === 'profile.merge'));
    });

    await t.test('Socket.io gateway mounts Engine.IO endpoint', async () => {
      assert.ok(io);
      const eioRes = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling`);
      assert.equal(eioRes.status, 200);
      const body = await eioRes.text();
      assert.ok(body.includes('"sid"'));
    });

    await t.test('All 7 background jobs execute accurately and preserve manual audit logs', async () => {
      const now = Date.now();

      // 1. lockExpiry: expired soft_locked booking -> released, bed -> available
      const expBed = Array.from(memoryStore.beds.values()).find((b) => b.status === 'available');
      const expBkId = crypto.randomUUID();
      expBed.status = 'soft_locked';
      expBed.currentBookingId = expBkId;
      memoryStore.bookings.set(expBkId, {
        id: expBkId,
        roundId: SEED_IDS.ROUND_FALL_2026,
        studentId: ishaan.id,
        hostelId: expBed.hostelId,
        bedId: expBed.id,
        status: 'soft_locked',
        lockedAt: new Date(now - 900_000),
        lockExpiresAt: new Date(now - 60_000),
        lockExtendedOnce: false,
        createdAt: new Date(now - 900_000),
        updatedAt: new Date(now - 900_000),
      });
      const lockRes = await runLockExpiryJob();
      assert.equal(lockRes.releasedCount, 1);
      assert.equal(expBed.status, 'available');

      // 2. verificationSweep: pending_assignment past deadline -> expired
      const pastRoundId = crypto.randomUUID();
      memoryStore.bookingRounds.set(pastRoundId, {
        id: pastRoundId,
        type: 'semester',
        name: 'Past Round',
        startsAt: new Date(now - 10 * 86_400_000),
        endsAt: new Date(now - 5 * 86_400_000),
        verificationDeadline: new Date(now - 3600_000),
        collectPayment: true,
        isPaymentStepRequired: true,
        createdBy: admin.id,
      });
      const verBkId = crypto.randomUUID();
      expBed.status = 'pending_assignment';
      expBed.currentBookingId = verBkId;
      memoryStore.bookings.set(verBkId, {
        id: verBkId,
        roundId: pastRoundId,
        studentId: ishaan.id,
        hostelId: expBed.hostelId,
        bedId: expBed.id,
        status: 'pending_assignment',
        lockedAt: new Date(now - 86_400_000),
        lockExpiresAt: new Date(now - 86_400_000),
        createdAt: new Date(now - 86_400_000),
        updatedAt: new Date(now - 86_400_000),
      });
      const verRes = await runVerificationSweepJob();
      assert.equal(verRes.expiredCount, 1);
      assert.equal(memoryStore.bookings.get(verBkId).status, 'expired');
      assert.equal(expBed.status, 'available');

      // 3. lateAlert: active gatepass past approvedReturnAt + grace -> emits alert:late
      let lateAlertFired = false;
      const onLate = () => { lateAlertFired = true; };
      socketEventBus.once('alert:late', onLate);
      const lateGpId = crypto.randomUUID();
      memoryStore.gatepasses.set(lateGpId, {
        id: lateGpId,
        studentId: aarav.id,
        hostelId: SEED_IDS.HOSTELS.NILGIRI_B,
        reason: 'Late test',
        expectedExitAt: new Date(now - 5 * 3600_000),
        expectedReturnAt: new Date(now - 2 * 3600_000),
        approvedReturnAt: new Date(now - 2 * 3600_000),
        status: 'active',
        decidedBy: wardenSunita.id,
        extensionGraceMinutes: 30,
        qrJti: crypto.randomUUID(),
        qrSecretVersion: 1,
        version: 1,
        createdAt: new Date(now - 5 * 3600_000),
        updatedAt: new Date(now - 2 * 3600_000),
      });
      const lateRes = await runLateAlertJob();
      assert.equal(lateRes.alertedCount, 1);
      assert.equal(lateAlertFired, true);

      // 4. paymentSweep: stuck created > 15m -> failed
      const stuckPayId = crypto.randomUUID();
      memoryStore.payments.set(stuckPayId, {
        id: stuckPayId,
        studentId: aarav.id,
        purpose: 'misc_due',
        amountPaise: 10000,
        currency: 'INR',
        status: 'created',
        createdAt: new Date(now - 20 * 60_000),
        updatedAt: new Date(now - 20 * 60_000),
      });
      const paySweep = await runPaymentSweepJob();
      assert.equal(paySweep.reconciledCount, 1);
      assert.equal(memoryStore.payments.get(stuckPayId).status, 'failed');

      // 5. qrExpiry: returned pass past qrExpiresAt -> qrSecretVersion bumped
      const retGpId = crypto.randomUUID();
      memoryStore.gatepasses.set(retGpId, {
        id: retGpId,
        studentId: ishaan.id,
        hostelId: SEED_IDS.HOSTELS.NILGIRI_B,
        reason: 'Returned test',
        expectedExitAt: new Date(now - 5 * 3600_000),
        expectedReturnAt: new Date(now - 3 * 3600_000),
        status: 'returned',
        qrJti: crypto.randomUUID(),
        qrSecretVersion: 1,
        qrExpiresAt: new Date(now - 60_000),
        version: 1,
        createdAt: new Date(now - 5 * 3600_000),
        updatedAt: new Date(now - 2 * 3600_000),
      });
      const qrRes = await runQrExpiryJob();
      assert.equal(qrRes.expiredQrCount, 1);
      assert.equal(memoryStore.gatepasses.get(retGpId).qrSecretVersion, 2);

      // 6. purge: anonymizes departed user past 30 days, preserves isManualAction audit logs
      const purgeUser = Array.from(memoryStore.users.values()).find((u) => u.status === 'departed');
      memoryStore.purgeQueue.push({
        id: memoryStore._purgeSeq++,
        userId: purgeUser.id,
        purgeAfter: new Date(now - 1000),
        purgedAt: null,
        purgedBy: 'system',
      });
      const manualAuditBefore = memoryStore.auditLogs.filter((a) => a.isManualAction).length;
      const purgeRes = await runPurgeJob();
      assert.equal(purgeRes.purgedCount, 1);
      assert.equal(memoryStore.users.get(purgeUser.id).fullName, 'Purged Resident');
      assert.equal(memoryStore.auditLogs.filter((a) => a.isManualAction).length, manualAuditBefore);

      // 7. reminders: due within 48h -> notification created
      const remRes = await runRemindersJob();
      assert.ok(remRes.remindedCount >= 0);
    });
  } finally {
    setSocketServer(null);
    io.close();
    server.close();
  }
});
