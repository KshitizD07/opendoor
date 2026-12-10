import { isPostgresMode, query, memoryStore } from '../../db/index.js';

/**
 * Hostels, Floors, Rooms, and Beds Read Repository.
 */
class HostelsRepository {
  async listHostels() {
    if (isPostgresMode()) {
      const { rows } = await query(
        `SELECT h.id, h.university_id, h.name, h.type, h.address, h.created_at,
                COUNT(b.id)::int AS capacity,
                COUNT(b.id) FILTER (WHERE b.status IN ('soft_locked', 'pending_assignment', 'assigned'))::int AS occupied,
                COUNT(b.id) FILTER (WHERE b.status = 'available')::int AS available,
                COALESCE(ARRAY_AGG(DISTINCT f.floor_number ORDER BY f.floor_number) FILTER (WHERE f.floor_number IS NOT NULL), '{}') AS floors
         FROM hostels h
         LEFT JOIN floors f ON f.hostel_id = h.id
         LEFT JOIN beds b ON b.hostel_id = h.id
         GROUP BY h.id
         ORDER BY h.name ASC`
      );
      return rows.map((r) => ({
        id: r.id,
        universityId: r.university_id,
        name: r.name,
        type: r.type,
        address: r.address,
        floors: r.floors,
        capacity: r.capacity,
        occupied: r.occupied,
        available: r.available,
        createdAt: r.created_at,
      }));
    }

    const result = [];
    for (const h of memoryStore.hostels.values()) {
      const floorNums = [];
      for (const f of memoryStore.floors.values()) {
        if (f.hostelId === h.id) floorNums.push(f.floorNumber);
      }
      floorNums.sort((a, b) => a - b);

      let capacity = 0;
      let occupied = 0;
      let available = 0;
      for (const b of memoryStore.beds.values()) {
        if (b.hostelId === h.id) {
          capacity += 1;
          if (b.status === 'available') available += 1;
          if (['soft_locked', 'pending_assignment', 'assigned'].includes(b.status)) {
            occupied += 1;
          }
        }
      }

      result.push({
        id: h.id,
        universityId: h.universityId,
        name: h.name,
        type: h.type,
        address: h.address,
        floors: floorNums,
        capacity,
        occupied,
        available,
        createdAt: h.createdAt,
      });
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  async findHostelByIdOrName(hostelIdOrName) {
    if (!hostelIdOrName) return null;
    if (isPostgresMode()) {
      const isUuid = /^[0-9a-f-]{36}$/i.test(hostelIdOrName);
      const { rows } = await query(
        isUuid
          ? 'SELECT * FROM hostels WHERE id = $1 LIMIT 1'
          : 'SELECT * FROM hostels WHERE lower(name) = lower($1) LIMIT 1',
        [hostelIdOrName]
      );
      if (!rows[0]) return null;
      const h = rows[0];
      return {
        id: h.id,
        universityId: h.university_id,
        name: h.name,
        type: h.type,
        address: h.address,
        createdAt: h.created_at,
      };
    }

    if (memoryStore.hostels.has(hostelIdOrName)) {
      return { ...memoryStore.hostels.get(hostelIdOrName) };
    }
    for (const h of memoryStore.hostels.values()) {
      if (h.name.toLowerCase() === String(hostelIdOrName).toLowerCase()) {
        return { ...h };
      }
    }
    return null;
  }

  async getBedsAvailability({ hostelId, floorId, floorNumber }) {
    if (isPostgresMode()) {
      const params = [hostelId];
      let floorFilter = '';
      if (floorId) {
        params.push(floorId);
        floorFilter = ` AND f.id = $${params.length}`;
      } else if (floorNumber !== undefined) {
        params.push(Number(floorNumber));
        floorFilter = ` AND f.floor_number = $${params.length}`;
      }

      const { rows: floorRows } = await query(
        `SELECT id, hostel_id, floor_number FROM floors WHERE hostel_id = $1 ORDER BY floor_number ASC`,
        [hostelId]
      );

      const { rows: roomRows } = await query(
        `SELECT r.id AS room_id, r.floor_id, r.hostel_id, r.room_number, r.type AS room_type,
                f.floor_number,
                b.id AS bed_id, b.label AS bed_label, b.status AS bed_status,
                b.current_booking_id, bk.lock_expires_at, bk.student_id AS holder_id,
                u.full_name AS occupant_name, u.roll_number AS holder_roll,
                fs.amount_paise
         FROM rooms r
         JOIN floors f ON f.id = r.floor_id
         JOIN beds b ON b.room_id = r.id
         LEFT JOIN bookings bk ON bk.id = b.current_booking_id
         LEFT JOIN users u ON u.id = bk.student_id
         LEFT JOIN LATERAL (
           SELECT amount_paise FROM fee_structures fs
           JOIN booking_rounds br ON br.id = fs.round_id
           WHERE fs.hostel_id = r.hostel_id AND fs.room_type = r.type
             AND br.starts_at <= now() AND br.ends_at >= now()
           ORDER BY br.starts_at DESC LIMIT 1
         ) fs ON true
         WHERE r.hostel_id = $1 ${floorFilter}
         ORDER BY f.floor_number ASC, r.room_number ASC, b.label ASC`,
        params
      );

      const roomsMap = new Map();
      for (const row of roomRows) {
        if (!roomsMap.has(row.room_id)) {
          roomsMap.set(row.room_id, {
            id: row.room_id,
            floorId: row.floor_id,
            floorNumber: row.floor_number,
            hostelId: row.hostel_id,
            roomNumber: row.room_number,
            type: row.room_type,
            beds: [],
          });
        }
        roomsMap.get(row.room_id).beds.push({
          id: row.bed_id,
          roomId: row.room_id,
          hostelId: row.hostel_id,
          label: row.bed_label,
          code: `${row.room_number}-${row.bed_label}`,
          roomNumber: row.room_number,
          status: row.bed_status,
          currentBookingId: row.current_booking_id,
          lockExpiresAt: row.lock_expires_at || null,
          secondsLeft:
            row.lock_expires_at && row.bed_status === 'soft_locked'
              ? Math.max(0, Math.floor((new Date(row.lock_expires_at).getTime() - Date.now()) / 1000))
              : null,
          amountPaise: row.amount_paise ? Number(row.amount_paise) : null,
          occupantName: row.bed_status === 'assigned' ? row.occupant_name : null,
          lockedByRoll: row.bed_status === 'soft_locked' ? row.holder_roll : null,
        });
      }

      return {
        floors: floorRows.map((f) => ({
          id: f.id,
          hostelId: f.hostel_id,
          floorNumber: f.floor_number,
        })),
        rooms: Array.from(roomsMap.values()),
      };
    }

    // In-memory parity path
    const now = new Date();
    let activeRound = null;
    for (const r of memoryStore.bookingRounds.values()) {
      if (new Date(r.startsAt) <= now && new Date(r.endsAt) >= now) {
        activeRound = r;
        break;
      }
    }

    const feeMap = new Map();
    if (activeRound) {
      for (const fs of memoryStore.feeStructures.values()) {
        if (fs.roundId === activeRound.id && fs.hostelId === hostelId) {
          feeMap.set(fs.roomType, fs.amountPaise);
        }
      }
    }

    const floors = Array.from(memoryStore.floors.values())
      .filter((f) => f.hostelId === hostelId)
      .sort((a, b) => a.floorNumber - b.floorNumber);

    const floorMap = new Map(floors.map((f) => [f.id, f]));

    const rooms = Array.from(memoryStore.rooms.values())
      .filter((r) => {
        if (r.hostelId !== hostelId) return false;
        if (floorId && r.floorId !== floorId) return false;
        if (floorNumber !== undefined) {
          const fl = floorMap.get(r.floorId);
          if (!fl || fl.floorNumber !== Number(floorNumber)) return false;
        }
        return true;
      })
      .map((r) => {
        const floor = floorMap.get(r.floorId);
        const beds = Array.from(memoryStore.beds.values())
          .filter((b) => b.roomId === r.id)
          .sort((a, b) => a.label.localeCompare(b.label))
          .map((b) => {
            const booking = b.currentBookingId ? memoryStore.bookings.get(b.currentBookingId) : null;
            const holder = booking ? memoryStore.users.get(booking.studentId) : null;
            const lockExpiresAt = booking?.lockExpiresAt || null;
            return {
              id: b.id,
              roomId: r.id,
              hostelId: r.hostelId,
              label: b.label,
              code: `${r.roomNumber}-${b.label}`,
              roomNumber: r.roomNumber,
              status: b.status,
              currentBookingId: b.currentBookingId,
              lockExpiresAt,
              secondsLeft:
                lockExpiresAt && b.status === 'soft_locked'
                  ? Math.max(0, Math.floor((new Date(lockExpiresAt).getTime() - Date.now()) / 1000))
                  : null,
              amountPaise: feeMap.get(r.type) ?? null,
              occupantName: b.status === 'assigned' && holder ? holder.fullName : null,
              lockedByRoll: b.status === 'soft_locked' && holder ? holder.rollNumber : null,
            };
          });

        return {
          id: r.id,
          floorId: r.floorId,
          floorNumber: floor ? floor.floorNumber : null,
          hostelId: r.hostelId,
          roomNumber: r.roomNumber,
          type: r.type,
          beds,
        };
      })
      .sort((a, b) => (a.floorNumber - b.floorNumber) || a.roomNumber.localeCompare(b.roomNumber));

    return { floors, rooms };
  }
}

export const hostelsRepository = new HostelsRepository();
export { HostelsRepository };
