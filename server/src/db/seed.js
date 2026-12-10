import crypto from 'node:crypto';
import env from '../config/env.js';
import { hashPassword } from '../utils/password.js';
import { generateTotpSecret } from '../utils/totp.js';
import { memoryStore } from './memoryStore.js';
import { getPool, initDb, isPostgresMode, closeDb } from './pool.js';
import logger from '../utils/logger.js';

export const SEED_IDS = {
  UNIVERSITY_ID: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  HOSTELS: {
    NILGIRI_B: '11111111-1111-4111-8111-111111111101',
    VINDHYA_A: '11111111-1111-4111-8111-111111111102',
    ARAVALLI_C: '11111111-1111-4111-8111-111111111103',
  },
  USERS: {
    ADMIN: '22222222-2222-4222-8222-222222222201',
    WARDEN_SUNITA: '22222222-2222-4222-8222-222222222202',
    WARDEN_MEERA: '22222222-2222-4222-8222-222222222203',
    GUARD_RAJESH: '22222222-2222-4222-8222-222222222204',
    STUDENT_AARAV: '8f3b7c21-6c84-4e3a-9214-b610f829c012',
    STUDENT_ANANYA: '22222222-2222-4222-8222-222222222205',
    STUDENT_ISHAAN: '22222222-2222-4222-8222-222222222206',
    STUDENT_PENDING: '22222222-2222-4222-8222-222222222207',
  },
  ROUND_FALL_2026: '33333333-3333-4333-8333-333333333301',
};

function buildSeedBlueprint() {
  const now = new Date();
  const daysFromNow = (d) => new Date(now.getTime() + d * 86_400_000);
  const toIsoDate = (d) => d.toISOString().slice(0, 10);

  const hostels = [
    {
      id: SEED_IDS.HOSTELS.NILGIRI_B,
      universityId: SEED_IDS.UNIVERSITY_ID,
      name: 'Nilgiri-B',
      type: 'boys',
      address: 'Nilgiri Residence · Wing B, North Campus',
      floors: [
        {
          number: 1,
          rooms: [
            { roomNumber: 'B-101', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'B-102', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 2,
          rooms: [
            { roomNumber: 'B-201', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'B-202', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'B-203', type: 'triple', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }, { label: 'C', status: 'blocked' }] },
            { roomNumber: 'B-204', type: 'double', beds: [{ label: 'A', status: 'assigned', assignedTo: SEED_IDS.USERS.STUDENT_AARAV }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 3,
          rooms: [
            { roomNumber: 'B-301', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'B-302', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'blocked' }] },
          ],
        },
      ],
    },
    {
      id: SEED_IDS.HOSTELS.VINDHYA_A,
      universityId: SEED_IDS.UNIVERSITY_ID,
      name: 'Vindhya-A',
      type: 'boys',
      address: 'Vindhya Annex · Block A, East Campus',
      floors: [
        {
          number: 1,
          rooms: [
            { roomNumber: 'A-101', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'A-102', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'A-104', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 2,
          rooms: [
            { roomNumber: 'A-201', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'A-202', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'A-204', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'blocked' }] },
          ],
        },
      ],
    },
    {
      id: SEED_IDS.HOSTELS.ARAVALLI_C,
      universityId: SEED_IDS.UNIVERSITY_ID,
      name: 'Aravalli-C',
      type: 'girls',
      address: 'Aravalli Graduate Wing, South Ridge',
      floors: [
        {
          number: 1,
          rooms: [
            { roomNumber: 'C-101', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'C-102', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 2,
          rooms: [
            { roomNumber: 'C-201', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'C-202', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 3,
          rooms: [
            { roomNumber: 'C-301', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'C-302', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
          ],
        },
        {
          number: 4,
          rooms: [
            { roomNumber: 'C-401', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'available' }] },
            { roomNumber: 'C-402', type: 'double', beds: [{ label: 'A', status: 'available' }, { label: 'B', status: 'blocked' }] },
          ],
        },
      ],
    },
  ];

  const feeTable = [
    { hostelId: SEED_IDS.HOSTELS.NILGIRI_B, roomType: 'double', amountPaise: 6000000 },
    { hostelId: SEED_IDS.HOSTELS.NILGIRI_B, roomType: 'triple', amountPaise: 4800000 },
    { hostelId: SEED_IDS.HOSTELS.VINDHYA_A, roomType: 'double', amountPaise: 5400000 },
    { hostelId: SEED_IDS.HOSTELS.VINDHYA_A, roomType: 'triple', amountPaise: 4400000 },
    { hostelId: SEED_IDS.HOSTELS.ARAVALLI_C, roomType: 'double', amountPaise: 6800000 },
    { hostelId: SEED_IDS.HOSTELS.ARAVALLI_C, roomType: 'triple', amountPaise: 5600000 },
  ];

  const assignments = [
    {
      id: '44444444-4444-4444-8444-444444444401',
      wardenId: SEED_IDS.USERS.WARDEN_SUNITA,
      hostelId: SEED_IDS.HOSTELS.NILGIRI_B,
      startDate: toIsoDate(daysFromNow(-30)),
      endDate: toIsoDate(daysFromNow(180)),
      isActing: false,
      assignedBy: SEED_IDS.USERS.ADMIN,
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      wardenId: SEED_IDS.USERS.WARDEN_SUNITA,
      hostelId: SEED_IDS.HOSTELS.VINDHYA_A,
      startDate: toIsoDate(daysFromNow(-30)),
      endDate: toIsoDate(daysFromNow(180)),
      isActing: false,
      assignedBy: SEED_IDS.USERS.ADMIN,
    },
    {
      id: '44444444-4444-4444-8444-444444444403',
      wardenId: SEED_IDS.USERS.WARDEN_MEERA,
      hostelId: SEED_IDS.HOSTELS.ARAVALLI_C,
      startDate: toIsoDate(daysFromNow(-30)),
      endDate: toIsoDate(daysFromNow(180)),
      isActing: false,
      assignedBy: SEED_IDS.USERS.ADMIN,
    },
  ];

  const gatepassRules = [
    { id: '55555555-5555-4555-8555-555555555501', hostelId: null, dayClass: 'weekday', passFreeFrom: '08:00:00', passFreeTo: '18:00:00' },
    { id: '55555555-5555-4555-8555-555555555502', hostelId: null, dayClass: 'weekend', passFreeFrom: null, passFreeTo: null },
    { id: '55555555-5555-4555-8555-555555555503', hostelId: null, dayClass: 'holiday', passFreeFrom: null, passFreeTo: null },
  ];

  return {
    now,
    daysFromNow,
    hostels,
    feeTable,
    assignments,
    gatepassRules,
  };
}

/**
 * Seed realistic domain data idempotently into memoryStore or PostgreSQL.
 */
export async function seedDatabase({ force = false } = {}) {
  const defaultPlain = env.SEED_DEFAULT_PASSWORD || crypto.randomBytes(16).toString('hex');
  const passwordHash = await hashPassword(defaultPlain);
  const adminTotpSecret = env.SEED_ADMIN_TOTP_SECRET || generateTotpSecret();
  const { now, daysFromNow, hostels, feeTable, assignments, gatepassRules } = buildSeedBlueprint();

  const demoUsers = [
    {
      id: SEED_IDS.USERS.ADMIN,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: 'ADM-001',
      email: 'admin@univ.edu',
      phone: '+919800000001',
      fullName: 'Vikramaditya Sen',
      passwordHash,
      role: 'super_admin',
      status: 'active',
      gender: 'male',
      totpSecret: adminTotpSecret,
      totpEnabled: true,
    },
    {
      id: SEED_IDS.USERS.WARDEN_SUNITA,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: 'WDN-NIL-01',
      email: 's.sharma@univ.edu',
      phone: '+919800000002',
      fullName: 'Dr. Sunita Sharma',
      passwordHash,
      role: 'warden',
      status: 'active',
      gender: 'female',
    },
    {
      id: SEED_IDS.USERS.WARDEN_MEERA,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: 'WDN-ARA-01',
      email: 'm.nair@univ.edu',
      phone: '+919800000003',
      fullName: 'Dr. Meera Nair',
      passwordHash,
      role: 'warden',
      status: 'active',
      gender: 'female',
    },
    {
      id: SEED_IDS.USERS.GUARD_RAJESH,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: 'SEC-MAIN-04',
      email: 'gate.north@univ.edu',
      phone: '+919800000004',
      fullName: 'Rajesh Verma',
      passwordHash,
      role: 'guard',
      status: 'active',
      gender: 'male',
    },
    {
      id: SEED_IDS.USERS.STUDENT_AARAV,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: '2026CS0412',
      email: 'aarav.mehta@univ.edu',
      phone: '+919876543210',
      fullName: 'Aarav Mehta',
      passwordHash,
      role: 'student',
      status: 'active',
      gender: 'male',
      hostelId: SEED_IDS.HOSTELS.NILGIRI_B,
    },
    {
      id: SEED_IDS.USERS.STUDENT_ANANYA,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: '2026CS0188',
      email: 'ananya.deshmukh@univ.edu',
      phone: '+919876543211',
      fullName: 'Ananya Deshmukh',
      passwordHash,
      role: 'student',
      status: 'active',
      gender: 'female',
    },
    {
      id: SEED_IDS.USERS.STUDENT_ISHAAN,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: '2026ME0210',
      email: 'ishaan.patel@univ.edu',
      phone: '+919876543212',
      fullName: 'Ishaan Patel',
      passwordHash,
      role: 'student',
      status: 'active',
      gender: 'male',
    },
    {
      id: SEED_IDS.USERS.STUDENT_PENDING,
      universityId: SEED_IDS.UNIVERSITY_ID,
      rollNumber: '2026EC0301',
      email: 'diya.verma@univ.edu',
      phone: '+919876543213',
      fullName: 'Diya Verma',
      passwordHash,
      role: 'student',
      status: 'pending_verification',
      gender: 'female',
    },
  ];

  if (!isPostgresMode()) {
    if (memoryStore.seeded && !force) {
      return { mode: 'memory', skipped: true };
    }
    if (force) {
      memoryStore.reset();
    }

    memoryStore.universities.set(SEED_IDS.UNIVERSITY_ID, {
      id: SEED_IDS.UNIVERSITY_ID,
      name: 'Opendoor National Institute of Technology',
      createdAt: now,
    });

    let aaravRoomId = null;
    let aaravBedId = null;

    for (const h of hostels) {
      memoryStore.hostels.set(h.id, {
        id: h.id,
        universityId: h.universityId,
        name: h.name,
        type: h.type,
        address: h.address,
        createdAt: now,
      });

      for (const f of h.floors) {
        const floorId = crypto.randomUUID();
        memoryStore.floors.set(floorId, {
          id: floorId,
          hostelId: h.id,
          floorNumber: f.number,
        });

        for (const r of f.rooms) {
          const roomId = crypto.randomUUID();
          memoryStore.rooms.set(roomId, {
            id: roomId,
            floorId,
            hostelId: h.id,
            roomNumber: r.roomNumber,
            type: r.type,
            createdAt: now,
          });

          for (const b of r.beds) {
            const bedId = crypto.randomUUID();
            if (b.assignedTo === SEED_IDS.USERS.STUDENT_AARAV) {
              aaravRoomId = roomId;
              aaravBedId = bedId;
            }
            memoryStore.beds.set(bedId, {
              id: bedId,
              roomId,
              hostelId: h.id,
              label: b.label,
              status: b.status,
              currentBookingId: null,
              updatedAt: now,
            });
          }
        }
      }
    }

    for (const u of demoUsers) {
      if (!memoryStore.users.has(u.id)) {
        memoryStore.users.set(u.id, {
          id: u.id,
          universityId: u.universityId,
          rollNumber: u.rollNumber,
          email: u.email.toLowerCase(),
          phone: u.phone || null,
          fullName: u.fullName,
          passwordHash: u.passwordHash,
          role: u.role,
          status: u.status,
          photoUrl: null,
          gender: u.gender || null,
          hostelId: u.hostelId || null,
          roomId: u.id === SEED_IDS.USERS.STUDENT_AARAV ? aaravRoomId : null,
          bedId: u.id === SEED_IDS.USERS.STUDENT_AARAV ? aaravBedId : null,
          tokenVersion: 1,
          totpSecret: u.totpSecret || null,
          totpEnabled: Boolean(u.totpEnabled),
          resetTokenHash: null,
          resetExpiresAt: null,
          departedAt: null,
          purgeAfter: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    memoryStore.bookingRounds.set(SEED_IDS.ROUND_FALL_2026, {
      id: SEED_IDS.ROUND_FALL_2026,
      type: 'semester',
      name: 'Fall 2026 Allotment',
      startsAt: daysFromNow(-7),
      endsAt: daysFromNow(30),
      verificationDeadline: daysFromNow(45),
      collectPayment: true,
      isPaymentStepRequired: true,
      createdBy: SEED_IDS.USERS.ADMIN,
      createdAt: now,
    });

    for (const fsItem of feeTable) {
      const fsId = crypto.randomUUID();
      memoryStore.feeStructures.set(fsId, {
        id: fsId,
        roundId: SEED_IDS.ROUND_FALL_2026,
        hostelId: fsItem.hostelId,
        roomType: fsItem.roomType,
        amountPaise: fsItem.amountPaise,
      });
    }

    if (aaravBedId) {
      const bookingId = '66666666-6666-4666-8666-666666666601';
      memoryStore.bookings.set(bookingId, {
        id: bookingId,
        roundId: SEED_IDS.ROUND_FALL_2026,
        studentId: SEED_IDS.USERS.STUDENT_AARAV,
        hostelId: SEED_IDS.HOSTELS.NILGIRI_B,
        bedId: aaravBedId,
        roommatePreference: 'Quiet study wing',
        status: 'assigned',
        lockedAt: daysFromNow(-10),
        lockExpiresAt: daysFromNow(-10),
        lockExtendedOnce: false,
        paymentId: null,
        assignedAt: daysFromNow(-9),
        verifiedBy: SEED_IDS.USERS.WARDEN_SUNITA,
        verificationNote: 'Physical verification complete',
        releasedAt: null,
        releaseReason: null,
        createdAt: daysFromNow(-10),
        updatedAt: daysFromNow(-9),
      });
      const bed = memoryStore.beds.get(aaravBedId);
      if (bed) {
        bed.currentBookingId = bookingId;
      }
      memoryStore.bookingEvents.push({
        id: memoryStore._bookingEventSeq++,
        bookingId,
        fromStatus: 'pending_assignment',
        toStatus: 'assigned',
        actorId: SEED_IDS.USERS.WARDEN_SUNITA,
        actorLabel: 'Dr. Sunita Sharma',
        meta: { seeded: true },
        createdAt: daysFromNow(-9),
      });
    }

    for (const a of assignments) {
      memoryStore.wardenHostelAssignments.set(a.id, { ...a, createdAt: now });
    }

    for (const r of gatepassRules) {
      memoryStore.gatepassRules.set(r.id, { ...r, updatedBy: SEED_IDS.USERS.ADMIN, updatedAt: now });
    }

    // Seed sample pending due for Aarav
    const dueId = '77777777-7777-4777-8777-777777777701';
    memoryStore.dues.set(dueId, {
      id: dueId,
      studentId: SEED_IDS.USERS.STUDENT_AARAV,
      type: 'other',
      description: 'December Mess & Utility Assessment',
      amountPaise: 485000,
      dueDate: daysFromNow(5).toISOString().slice(0, 10),
      status: 'pending',
      bookingId: null,
      createdBy: SEED_IDS.USERS.WARDEN_SUNITA,
      disputeStatus: null,
      disputeReason: null,
      disputeResponse: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    memoryStore.seeded = true;
    logger.info('Seeded in-memory parity database (Nilgiri-B, Vindhya-A, Aravalli-C, demo users, round, rules).');
    return { mode: 'memory', skipped: false };
  }

  // PostgreSQL seed path
  const pool = getPool();
  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT count(*)::int AS cnt FROM universities');
    if (existing.rows[0].cnt > 0 && !force) {
      return { mode: 'postgres', skipped: true };
    }

    await client.query('BEGIN');
    await client.query(
      `INSERT INTO universities (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.UNIVERSITY_ID, 'Opendoor National Institute of Technology']
    );

    let aaravRoomId = null;
    let aaravBedId = null;

    for (const h of hostels) {
      await client.query(
        `INSERT INTO hostels (id, university_id, name, type, address)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
        [h.id, h.universityId, h.name, h.type, h.address]
      );

      for (const f of h.floors) {
        const floorRes = await client.query(
          `INSERT INTO floors (hostel_id, floor_number)
           VALUES ($1, $2)
           ON CONFLICT (hostel_id, floor_number) DO UPDATE SET floor_number = EXCLUDED.floor_number
           RETURNING id`,
          [h.id, f.number]
        );
        const floorId = floorRes.rows[0].id;

        for (const r of f.rooms) {
          const roomRes = await client.query(
            `INSERT INTO rooms (floor_id, hostel_id, room_number, type)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (floor_id, room_number) DO UPDATE SET type = EXCLUDED.type
             RETURNING id`,
            [floorId, h.id, r.roomNumber, r.type]
          );
          const roomId = roomRes.rows[0].id;

          for (const b of r.beds) {
            const bedRes = await client.query(
              `INSERT INTO beds (room_id, hostel_id, label, status)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (room_id, label) DO UPDATE SET status = EXCLUDED.status
               RETURNING id`,
              [roomId, h.id, b.label, b.status]
            );
            if (b.assignedTo === SEED_IDS.USERS.STUDENT_AARAV) {
              aaravRoomId = roomId;
              aaravBedId = bedRes.rows[0].id;
            }
          }
        }
      }
    }

    for (const u of demoUsers) {
      await client.query(
        `INSERT INTO users (
           id, university_id, roll_number, email, phone, full_name, password_hash,
           role, status, gender, hostel_id, room_id, bed_id, totp_secret, totp_enabled
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.universityId,
          u.rollNumber,
          u.email.toLowerCase(),
          u.phone || null,
          u.fullName,
          u.passwordHash,
          u.role,
          u.status,
          u.gender || null,
          u.hostelId || null,
          u.id === SEED_IDS.USERS.STUDENT_AARAV ? aaravRoomId : null,
          u.id === SEED_IDS.USERS.STUDENT_AARAV ? aaravBedId : null,
          u.totpSecret || null,
          Boolean(u.totpEnabled),
        ]
      );
    }

    await client.query(
      `INSERT INTO booking_rounds (
         id, type, name, starts_at, ends_at, verification_deadline,
         collect_payment, is_payment_step_required, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO NOTHING`,
      [
        SEED_IDS.ROUND_FALL_2026,
        'semester',
        'Fall 2026 Allotment',
        daysFromNow(-7),
        daysFromNow(30),
        daysFromNow(45),
        true,
        true,
        SEED_IDS.USERS.ADMIN,
      ]
    );

    for (const fsItem of feeTable) {
      await client.query(
        `INSERT INTO fee_structures (round_id, hostel_id, room_type, amount_paise)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (round_id, hostel_id, room_type) DO NOTHING`,
        [SEED_IDS.ROUND_FALL_2026, fsItem.hostelId, fsItem.roomType, fsItem.amountPaise]
      );
    }

    for (const a of assignments) {
      await client.query(
        `INSERT INTO warden_hostel_assignments (id, warden_id, hostel_id, start_date, end_date, is_acting, assigned_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
        [a.id, a.wardenId, a.hostelId, a.startDate, a.endDate, a.isActing, a.assignedBy]
      );
    }

    for (const r of gatepassRules) {
      await client.query(
        `INSERT INTO gatepass_rules (id, hostel_id, day_class, pass_free_from, pass_free_to, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [r.id, r.hostelId, r.dayClass, r.passFreeFrom, r.passFreeTo, SEED_IDS.USERS.ADMIN]
      );
    }

    await client.query('COMMIT');
    logger.info('Seeded PostgreSQL database.');
    return { mode: 'postgres', skipped: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Allow direct CLI execution: `node src/db/seed.js`
if (process.argv[1] && pathCompare(process.argv[1])) {
  initDb()
    .then(() => seedDatabase({ force: process.argv.includes('--force') }))
    .then(async (res) => {
      logger.info('Seed complete:', res);
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error('Seed failed:', err);
      await closeDb();
      process.exit(1);
    });
}

function pathCompare(arg) {
  return import.meta.url.endsWith(arg.replace(/\\/g, '/')) || arg.endsWith('seed.js');
}
