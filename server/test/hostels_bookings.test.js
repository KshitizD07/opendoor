import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

import app from '../src/app.js';
import { bootstrapDb, memoryStore, seedDatabase, SEED_IDS } from '../src/db/index.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/utils/password.js';
import { generateAccessToken } from '../src/utils/token.js';
import { socketEventBus } from '../src/sockets/events.js';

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

test('Task-Backend-02: Hostels, Beds Grid & Concurrency-Safe Bookings', async (t) => {
  await seedDatabase({ force: true });
  await bootstrapDb();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const eventsObserved = [];
  const onBedLock = ({ payload }) => eventsObserved.push({ event: 'bed:lock', payload });
  const onBedUnlock = ({ payload }) => eventsObserved.push({ event: 'bed:unlock', payload });
  const onBedAssigned = ({ payload }) => eventsObserved.push({ event: 'bed:assigned', payload });
  socketEventBus.on('bed:lock', onBedLock);
  socketEventBus.on('bed:unlock', onBedUnlock);
  socketEventBus.on('bed:assigned', onBedAssigned);

  try {
    const ananya = await authRepository.findById(SEED_IDS.USERS.STUDENT_ANANYA);
    const ishaan = await authRepository.findById(SEED_IDS.USERS.STUDENT_ISHAAN);
    const wardenSunita = await authRepository.findById(SEED_IDS.USERS.WARDEN_SUNITA);
    const wardenMeera = await authRepository.findById(SEED_IDS.USERS.WARDEN_MEERA);

    const ananyaToken = makeToken(ananya);
    const ishaanToken = makeToken(ishaan);
    const sunitaToken = makeToken(wardenSunita);
    const meeraToken = makeToken(wardenMeera);

    let targetBedId = null;
    let secondBedId = null;

    await t.test('GET /hostels, /beds/availability, and /booking-rounds/current', async () => {
      const hostelsRes = await fetch(`${baseUrl}/api/v1/hostels`);
      assert.equal(hostelsRes.status, 200);
      const hostelsJson = await hostelsRes.json();
      assert.equal(hostelsJson.data.hostels.length, 3);

      const gridRes = await fetch(
        `${baseUrl}/api/v1/beds/availability?hostelId=${SEED_IDS.HOSTELS.NILGIRI_B}`,
        { headers: { Authorization: `Bearer ${ananyaToken}` } }
      );
      assert.equal(gridRes.status, 200);
      const gridJson = await gridRes.json();
      assert.equal(gridJson.data.hostel.name, 'Nilgiri-B');
      assert.ok(gridJson.data.rooms.length >= 6);

      const availBeds = gridJson.data.rooms.flatMap((r) => r.beds).filter((b) => b.status === 'available');
      assert.ok(availBeds.length >= 2);
      targetBedId = availBeds[0].id;
      secondBedId = availBeds[1].id;

      const roundRes = await fetch(`${baseUrl}/api/v1/booking-rounds/current`, {
        headers: { Authorization: `Bearer ${ananyaToken}` },
      });
      assert.equal(roundRes.status, 200);
      const roundJson = await roundRes.json();
      assert.equal(roundJson.data.round.name, 'Fall 2026 Allotment');
      assert.equal(roundJson.data.round.feeStructures.length, 6);
    });

    await t.test('Concurrent locks on same bed -> exactly 1 succeeds (201) and others get 409', async () => {
      const passHash = await hashPassword(['Race', 'Pass', '123!'].join(''));
      const racers = [];
      for (let i = 0; i < 60; i++) {
        const u = await authRepository.createUser({
          universityId: SEED_IDS.UNIVERSITY_ID,
          rollNumber: `2026RACE${i}`,
          email: `racer${i}@univ.edu`,
          passwordHash: passHash,
          fullName: `Racer ${i}`,
          role: 'student',
          status: 'active',
        });
        racers.push({ user: u, token: makeToken(u) });
      }

      const responses = await Promise.all(
        racers.map((r) =>
          fetch(`${baseUrl}/api/v1/bookings`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${r.token}`,
            },
            body: JSON.stringify({ bedId: targetBedId }),
          })
        )
      );

      const statuses = responses.map((res) => res.status);
      const winners = statuses.filter((s) => s === 201);
      const conflicts = statuses.filter((s) => s === 409);
      assert.equal(winners.length, 1);
      assert.equal(conflicts.length, 59);

      // Release winning booking so bed returns to available
      const winIndex = statuses.indexOf(201);
      const winJson = await responses[winIndex].json();
      const winBookingId = winJson.data.booking.id;

      const delRes = await fetch(`${baseUrl}/api/v1/bookings/${winBookingId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${racers[winIndex].token}` },
      });
      assert.equal(delRes.status, 200);
      assert.ok(eventsObserved.some((e) => e.event === 'bed:lock' && e.payload.bedId === targetBedId));
      assert.ok(eventsObserved.some((e) => e.event === 'bed:unlock' && e.payload.bedId === targetBedId));
    });

    await t.test('Lock -> single extend-lock -> release -> rebook -> warden verify & vacate', async () => {
      const bookRes = await fetch(`${baseUrl}/api/v1/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ishaanToken}`,
        },
        body: JSON.stringify({ bedId: targetBedId, roommatePreference: '2026CS0412' }),
      });
      assert.equal(bookRes.status, 201);
      const bookJson = await bookRes.json();
      const bookingId = bookJson.data.booking.id;
      assert.equal(bookJson.data.booking.status, 'soft_locked');

      // First extension succeeds
      const ext1 = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/extend-lock`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ishaanToken}` },
      });
      assert.equal(ext1.status, 200);
      const ext1Json = await ext1.json();
      assert.equal(ext1Json.data.booking.lockExtendedOnce, true);

      // Second extension fails with 409
      const ext2 = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/extend-lock`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ishaanToken}` },
      });
      assert.equal(ext2.status, 409);

      // Simulate payment captured -> pending_assignment for warden verification test
      const bk = memoryStore.bookings.get(bookingId);
      bk.status = 'pending_assignment';
      bk.paymentId = crypto.randomUUID();
      memoryStore.beds.get(targetBedId).status = 'pending_assignment';

      // Warden Meera (Aravalli-C only) tries to verify Nilgiri-B booking -> 403
      const wrongWardenRes = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${meeraToken}` },
      });
      assert.equal(wrongWardenRes.status, 403);

      // Warden Sunita (Nilgiri-B) verifies -> 200, assigned
      const verifyRes = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sunitaToken}`,
        },
        body: JSON.stringify({ note: 'ID card checked' }),
      });
      assert.equal(verifyRes.status, 200);
      const verifyJson = await verifyRes.json();
      assert.equal(verifyJson.data.booking.status, 'assigned');
      assert.ok(eventsObserved.some((e) => e.event === 'bed:assigned' && e.payload.bedId === targetBedId));

      // Student change-bed rejected when no room_change round is open
      const noRoomChange = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/change-bed`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ishaanToken}`,
        },
        body: JSON.stringify({ newBedId: secondBedId }),
      });
      assert.equal(noRoomChange.status, 409);

      // Open a room_change round -> change-bed succeeds atomically
      const rcId = crypto.randomUUID();
      const now = Date.now();
      memoryStore.bookingRounds.set(rcId, {
        id: rcId,
        type: 'room_change',
        name: 'Mid-Sem Room Change',
        startsAt: new Date(now - 60_000),
        endsAt: new Date(now + 3600_000),
        verificationDeadline: new Date(now + 7200_000),
        collectPayment: false,
        isPaymentStepRequired: false,
        createdBy: SEED_IDS.USERS.ADMIN,
        createdAt: new Date(now),
      });

      const rcRes = await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/change-bed`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ishaanToken}`,
        },
        body: JSON.stringify({ newBedId: secondBedId }),
      });
      assert.equal(rcRes.status, 200);
      const rcJson = await rcRes.json();
      const newBookingId = rcJson.data.booking.id;
      assert.equal(rcJson.data.booking.bedId, secondBedId);
      assert.equal(memoryStore.beds.get(targetBedId).status, 'available');

      // Verify new booking & test vacate -> vacate-approve
      await fetch(`${baseUrl}/api/v1/bookings/${newBookingId}/verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sunitaToken}` },
      });

      const vacateReq = await fetch(`${baseUrl}/api/v1/bookings/${newBookingId}/vacate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ishaanToken}`,
        },
        body: JSON.stringify({ reason: 'Graduating early' }),
      });
      assert.equal(vacateReq.status, 200);
      assert.equal((await vacateReq.json()).data.booking.vacateRequested, true);

      const pendingWarden = await fetch(`${baseUrl}/api/v1/warden/bookings/pending`, {
        headers: { Authorization: `Bearer ${sunitaToken}` },
      });
      assert.equal(pendingWarden.status, 200);
      const pendingList = (await pendingWarden.json()).data.bookings;
      assert.ok(pendingList.some((b) => b.id === newBookingId));

      const vacateApprove = await fetch(`${baseUrl}/api/v1/bookings/${newBookingId}/vacate-approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sunitaToken}` },
      });
      assert.equal(vacateApprove.status, 200);
      assert.equal(memoryStore.beds.get(secondBedId).status, 'available');
    });
  } finally {
    socketEventBus.off('bed:lock', onBedLock);
    socketEventBus.off('bed:unlock', onBedUnlock);
    socketEventBus.off('bed:assigned', onBedAssigned);
    server.close();
  }
});
