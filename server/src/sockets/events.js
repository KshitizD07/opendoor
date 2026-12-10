import { EventEmitter } from 'node:events';

let _io = null;

/**
 * In-process event bus used alongside Socket.io so unit/integration tests
 * and background listeners can assert emitted events without a live WS client.
 */
export const socketEventBus = new EventEmitter();

export function setSocketServer(io) {
  _io = io;
}

export function getSocketServer() {
  return _io;
}

function emitToRooms(rooms, eventName, payload) {
  socketEventBus.emit(eventName, { rooms, payload });
  if (!_io) return;

  const uniqueRooms = [...new Set(rooms.filter(Boolean))];
  if (uniqueRooms.length === 0) {
    _io.emit(eventName, payload);
    return;
  }

  let broadcaster = _io;
  for (const room of uniqueRooms) {
    broadcaster = broadcaster.to(room);
  }
  broadcaster.emit(eventName, payload);
}

export function emitBedLock({ bedId, roomId, hostelId, floorId, status = 'soft_locked', lockExpiresAt = null }) {
  const payload = { bedId, roomId, hostelId, floorId, status, lockExpiresAt };
  emitToRooms(
    [`grid:${hostelId}:all`, floorId ? `grid:${hostelId}:${floorId}` : null, `hostel:${hostelId}`],
    'bed:lock',
    payload
  );
}

export function emitBedUnlock({ bedId, roomId, hostelId, floorId, status = 'available' }) {
  const payload = { bedId, roomId, hostelId, floorId, status, lockExpiresAt: null };
  emitToRooms(
    [`grid:${hostelId}:all`, floorId ? `grid:${hostelId}:${floorId}` : null, `hostel:${hostelId}`],
    'bed:unlock',
    payload
  );
}

export function emitBedAssigned({ bedId, roomId, hostelId, floorId, studentId }) {
  const payload = { bedId, roomId, hostelId, floorId, status: 'assigned' };
  emitToRooms(
    [
      `grid:${hostelId}:all`,
      floorId ? `grid:${hostelId}:${floorId}` : null,
      `hostel:${hostelId}`,
      studentId ? `user:${studentId}` : null,
    ],
    'bed:assigned',
    payload
  );
}

export function emitGridInvalidate({ hostelId, floorId = null }) {
  emitToRooms(
    [`grid:${hostelId}:all`, floorId ? `grid:${hostelId}:${floorId}` : null],
    'grid:invalidate',
    { hostelId, floorId }
  );
}

export function emitLockCountdown({ bookingId, studentId, secondsLeft }) {
  emitToRooms([`user:${studentId}`], 'lock:countdown', { bookingId, secondsLeft });
}

export function emitPaymentStatus({ studentId, paymentId, status, receiptUrl = null }) {
  emitToRooms([`user:${studentId}`], 'payment:status', { paymentId, status, receiptUrl });
}

export function emitNotificationNew({ userId, type, title, body, data = {} }) {
  emitToRooms([`user:${userId}`], 'notification:new', { type, title, body, data });
}

export function emitGatepassNew({ gatepassId, student, hostelId, times }) {
  emitToRooms([`hostel:${hostelId}`], 'gatepass:new', { gatepassId, student, hostelId, times });
}

export function emitGatepassDecided({ gatepassId, studentId, status, approvedReturnAt = null }) {
  emitToRooms([`user:${studentId}`], 'gatepass:decided', { gatepassId, status, approvedReturnAt });
}

export function emitGatepassRevoked({ gatepassId, hostelId, qrJti }) {
  emitToRooms([`guards:${hostelId}`], 'gatepass:revoked', { gatepassId, qrJti });
}

export function emitScanResult({ guardId, hostelId, gatepassId, verdict, student }) {
  emitToRooms([`user:${guardId}`, hostelId ? `hostel:${hostelId}` : null], 'scan:result', {
    gatepassId,
    verdict,
    student,
  });
}

export function emitAlertLate({ hostelId, gatepassId, student, minutesLate }) {
  emitToRooms([`hostel:${hostelId}`, 'role:super_admin'], 'alert:late', {
    gatepassId,
    student,
    minutesLate,
  });
}

export function emitExtensionRequested({ hostelId, gatepassId, newReturnAt }) {
  emitToRooms([`hostel:${hostelId}`], 'extension:requested', { gatepassId, newReturnAt });
}

export function emitExtensionDecided({ studentId, gatepassId, status, newReturnAt = null }) {
  emitToRooms([`user:${studentId}`], 'extension:decided', { gatepassId, status, newReturnAt });
}
