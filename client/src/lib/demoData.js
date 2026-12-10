/**
 * Realistic domain mock & offline-fallback dataset for Opendoor.
 * Used gracefully when the Express/PostgreSQL backend is not running,
 * while keeping exact field names aligned with CONTRACT/api.md & DOCS/schema.sql.
 */

export const HOSTEL_BLOCKS = [
  {
    id: 'nilgiri-b',
    name: 'Nilgiri Residence · Wing B',
    code: 'NIL-B',
    floors: [1, 2, 3],
    warden: 'Dr. Sunita Sharma',
    curfew: '22:00 IST',
    feePerSem: 60000,
    capacity: 72,
    occupied: 58,
  },
  {
    id: 'vindhya-a',
    name: 'Vindhya Annex · Block A',
    code: 'VIN-A',
    floors: [1, 2],
    warden: 'Prof. Arvind Kulkarni',
    curfew: '22:30 IST',
    feePerSem: 54000,
    capacity: 48,
    occupied: 39,
  },
  {
    id: 'aravalli-c',
    name: 'Aravalli Graduate Wing',
    code: 'ARA-C',
    floors: [1, 2, 3, 4],
    warden: 'Dr. Meera Nair',
    curfew: '23:00 IST',
    feePerSem: 68000,
    capacity: 64,
    occupied: 61,
  },
];

export const WING_MODEL_ROOMS = {
  'nilgiri-b': [
    { id: 'B-101', floor: 1, x: -1.3, z: -0.58, state: 'available', tariff: 58000 },
    { id: 'B-102', floor: 1, x: 0, z: -0.58, state: 'soft_locked', tariff: 58000 },
    { id: 'B-103', floor: 1, x: 1.3, z: -0.58, state: 'assigned', tariff: 58000 },
    { id: 'B-201', floor: 2, x: -1.3, z: 0.58, state: 'available', tariff: 60000 },
    { id: 'B-202', floor: 2, x: 0, z: 0.58, state: 'soft_locked', tariff: 62000 },
    { id: 'B-204', floor: 2, x: 1.3, z: 0.58, state: 'yours', tariff: 60000 },
    { id: 'B-301', floor: 3, x: -0.85, z: 0, state: 'available', tariff: 74000 },
    { id: 'B-302', floor: 3, x: 0.85, z: 0, state: 'blocked', tariff: 74000 },
  ],
  'vindhya-a': [
    { id: 'A-101', floor: 1, x: -1.3, z: -0.58, state: 'assigned', tariff: 54000 },
    { id: 'A-102', floor: 1, x: 0, z: -0.58, state: 'available', tariff: 54000 },
    { id: 'A-104', floor: 1, x: 1.3, z: -0.58, state: 'available', tariff: 54000 },
    { id: 'A-201', floor: 2, x: -1.3, z: 0.58, state: 'soft_locked', tariff: 54000 },
    { id: 'A-202', floor: 2, x: 0, z: 0.58, state: 'available', tariff: 54000 },
    { id: 'A-204', floor: 2, x: 1.3, z: 0.58, state: 'blocked', tariff: 54000 },
  ],
  'aravalli-c': [
    { id: 'C-101', floor: 1, x: -1.1, z: -0.55, state: 'assigned', tariff: 68000 },
    { id: 'C-102', floor: 1, x: 1.1, z: -0.55, state: 'available', tariff: 68000 },
    { id: 'C-201', floor: 2, x: -1.1, z: 0.55, state: 'soft_locked', tariff: 68000 },
    { id: 'C-202', floor: 2, x: 1.1, z: 0.55, state: 'assigned', tariff: 68000 },
    { id: 'C-301', floor: 3, x: -1.1, z: -0.55, state: 'available', tariff: 68000 },
    { id: 'C-302', floor: 3, x: 1.1, z: -0.55, state: 'assigned', tariff: 68000 },
    { id: 'C-401', floor: 4, x: -0.85, z: 0, state: 'available', tariff: 72000 },
    { id: 'C-402', floor: 4, x: 0.85, z: 0, state: 'blocked', tariff: 72000 },
  ],
};

export function resolveWingRooms(wing) {
  const key = wing?.modelKey || wing?.id;
  if (key && WING_MODEL_ROOMS[key]) return WING_MODEL_ROOMS[key];
  const nameLower = String(wing?.name || '').toLowerCase();
  if (nameLower.includes('vindhya')) return WING_MODEL_ROOMS['vindhya-a'];
  if (nameLower.includes('aravalli')) return WING_MODEL_ROOMS['aravalli-c'];
  return WING_MODEL_ROOMS['nilgiri-b'];
}

const now = Date.now();

export const INITIAL_ROOMS = [
  {
    id: 'nil-b-201',
    hostelId: 'nilgiri-b',
    floor: 2,
    roomNumber: 'B-201',
    type: 'Double Sharing · Attached Bath',
    beds: [
      { id: 'b-201-a', code: 'B-201-A', roomNumber: 'B-201', status: 'assigned', price: 60000, occupant: 'Rohan Kulkarni' },
      { id: 'b-201-b', code: 'B-201-B', roomNumber: 'B-201', status: 'available', price: 60000 },
    ],
  },
  {
    id: 'nil-b-202',
    hostelId: 'nilgiri-b',
    floor: 2,
    roomNumber: 'B-202',
    type: 'Double Sharing · Balcony',
    beds: [
      { id: 'b-202-a', code: 'B-202-A', roomNumber: 'B-202', status: 'available', price: 62000 },
      { id: 'b-202-b', code: 'B-202-B', roomNumber: 'B-202', status: 'soft_locked', price: 62000, lockExpiresAt: new Date(now + 7 * 60 * 1000 + 42 * 1000).toISOString(), lockedBy: '2026ME0114' },
    ],
  },
  {
    id: 'nil-b-203',
    hostelId: 'nilgiri-b',
    floor: 2,
    roomNumber: 'B-203',
    type: 'Triple Sharing · Corner',
    beds: [
      { id: 'b-203-a', code: 'B-203-A', roomNumber: 'B-203', status: 'assigned', price: 48000, occupant: 'Kabir Sen' },
      { id: 'b-203-b', code: 'B-203-B', roomNumber: 'B-203', status: 'available', price: 48000 },
      { id: 'b-203-c', code: 'B-203-C', roomNumber: 'B-203', status: 'blocked', price: 48000 },
    ],
  },
  {
    id: 'nil-b-204',
    hostelId: 'nilgiri-b',
    floor: 2,
    roomNumber: 'B-204',
    type: 'Double Sharing · Attached Bath',
    beds: [
      { id: 'b-204-a', code: 'B-204-A', roomNumber: 'B-204', status: 'assigned', price: 60000, occupant: 'Aarav Mehta' },
      { id: 'b-204-b', code: 'B-204-B', roomNumber: 'B-204', status: 'available', price: 60000 },
    ],
  },
  {
    id: 'nil-b-101',
    hostelId: 'nilgiri-b',
    floor: 1,
    roomNumber: 'B-101',
    type: 'Double Sharing · Courtyard',
    beds: [
      { id: 'b-101-a', code: 'B-101-A', roomNumber: 'B-101', status: 'available', price: 58000 },
      { id: 'b-101-b', code: 'B-101-B', roomNumber: 'B-101', status: 'assigned', price: 58000, occupant: 'Devansh Joshi' },
    ],
  },
  {
    id: 'nil-b-102',
    hostelId: 'nilgiri-b',
    floor: 1,
    roomNumber: 'B-102',
    type: 'Double Sharing · Courtyard',
    beds: [
      { id: 'b-102-a', code: 'B-102-A', roomNumber: 'B-102', status: 'soft_locked', price: 58000, lockExpiresAt: new Date(now + 108 * 1000).toISOString(), lockedBy: '2026CS0319' },
      { id: 'b-102-b', code: 'B-102-B', roomNumber: 'B-102', status: 'available', price: 58000 },
    ],
  },
  {
    id: 'nil-b-301',
    hostelId: 'nilgiri-b',
    floor: 3,
    roomNumber: 'B-301',
    type: 'Single Studio · Quiet Wing',
    beds: [
      { id: 'b-301-a', code: 'B-301-A', roomNumber: 'B-301', status: 'available', price: 74000 },
    ],
  },
  {
    id: 'vin-a-104',
    hostelId: 'vindhya-a',
    floor: 1,
    roomNumber: 'A-104',
    type: 'Double Sharing · North Lawn',
    beds: [
      { id: 'a-104-a', code: 'A-104-A', roomNumber: 'A-104', status: 'available', price: 54000 },
      { id: 'a-104-b', code: 'A-104-B', roomNumber: 'A-104', status: 'assigned', price: 54000, occupant: 'Vikram Rao' },
    ],
  },
  {
    id: 'vin-a-202',
    hostelId: 'vindhya-a',
    floor: 2,
    roomNumber: 'A-202',
    type: 'Double Sharing · East Wing',
    beds: [
      { id: 'a-202-a', code: 'A-202-A', roomNumber: 'A-202', status: 'available', price: 54000 },
      { id: 'a-202-b', code: 'A-202-B', roomNumber: 'A-202', status: 'available', price: 54000 },
    ],
  },
  {
    id: 'ara-c-401',
    hostelId: 'aravalli-c',
    floor: 4,
    roomNumber: 'C-401',
    type: 'Single Research Suite',
    beds: [
      { id: 'c-401-a', code: 'C-401-A', roomNumber: 'C-401', status: 'available', price: 68000 },
    ],
  },
];

export const INITIAL_GATEPASSES = [
  {
    id: 'GP-2026-8812',
    qrJti: 'jti_9a2f7c01e4',
    studentName: 'Aarav Mehta',
    rollNumber: '2026CS0412',
    hostel: 'Nilgiri Wing B',
    bedCode: 'B-204-A',
    destination: 'National City Library · Design Symposium',
    reason: 'Academic seminar and archival research reference.',
    departureAt: 'Today, 16:00 IST',
    expectedReturnAt: 'Today, 21:30 IST',
    status: 'approved',
    approvedBy: 'Dr. Sunita Sharma',
    expiresAt: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'GP-2026-8790',
    qrJti: 'jti_4b81d220a9',
    studentName: 'Aarav Mehta',
    rollNumber: '2026CS0412',
    hostel: 'Nilgiri Wing B',
    bedCode: 'B-204-A',
    destination: 'Metro Station · Family Visit',
    reason: 'Weekend home leave.',
    departureAt: '05 Dec, 18:00 IST',
    expectedReturnAt: '07 Dec, 20:30 IST',
    status: 'returned',
    approvedBy: 'Dr. Sunita Sharma',
  },
  {
    id: 'GP-2026-8741',
    qrJti: 'jti_1c09aa51f3',
    studentName: 'Aarav Mehta',
    rollNumber: '2026CS0412',
    hostel: 'Nilgiri Wing B',
    bedCode: 'B-204-A',
    destination: 'City Medical Center',
    reason: 'Dental checkup appointment.',
    departureAt: '28 Nov, 10:15 IST',
    expectedReturnAt: '28 Nov, 14:00 IST',
    status: 'returned',
    approvedBy: 'Dr. Sunita Sharma',
  },
];

export const STUDENT_DUES = [
  {
    id: 'INV-2026-SEM1-0412',
    title: 'Autumn Semester Hostel Fee · B-204-A',
    amount: 60000,
    dueDate: '15 Oct 2026',
    reference: 'rzp_order_981a72c',
    status: 'paid',
  },
  {
    id: 'INV-2026-SEC-0412',
    title: 'Refundable Hostel Caution Deposit',
    amount: 10000,
    dueDate: '15 Oct 2026',
    reference: 'rzp_order_981a10f',
    status: 'paid',
  },
  {
    id: 'INV-2026-MESS-12',
    title: 'December Mess & Utility Assessment',
    amount: 4850,
    dueDate: '15 Dec 2026',
    reference: 'PENDING-DEC-0412',
    status: 'pending',
  },
];

export const WARDEN_PASS_QUEUE = [
  {
    id: 'GP-2026-8840',
    studentName: 'Ananya Deshmukh',
    rollNumber: '2026CS0188',
    room: 'B-112-A',
    destination: 'Central Railway Terminal',
    reason: 'Attending sibling convocation in Pune.',
    departureAt: 'Today, 19:30 IST',
    expectedReturnAt: '11 Dec, 21:00 IST',
    submittedAt: '14 mins ago',
    status: 'pending',
    lateFlags: 0,
  },
  {
    id: 'GP-2026-8839',
    studentName: 'Siddharth Verma',
    rollNumber: '2025EE0044',
    room: 'B-305-B',
    destination: 'Innovation Hub · Hackathon',
    reason: 'Overnight hardware build sprint at city incubator.',
    departureAt: 'Today, 20:00 IST',
    expectedReturnAt: '10 Dec, 11:00 IST',
    submittedAt: '32 mins ago',
    status: 'extension_requested',
    lateFlags: 1,
  },
  {
    id: 'GP-2026-8835',
    studentName: 'Ishaan Patel',
    rollNumber: '2026ME0210',
    room: 'A-204-B',
    destination: 'Sector 18 Bookstore & Pharmacy',
    reason: 'Picking up prescribed spectacles and textbooks.',
    departureAt: 'Today, 17:45 IST',
    expectedReturnAt: 'Today, 21:15 IST',
    submittedAt: '51 mins ago',
    status: 'pending',
    lateFlags: 0,
  },
];

export const WARDEN_LATE_ALERTS = [
  {
    id: 'GP-2026-8801',
    studentName: 'Pranav Nair',
    rollNumber: '2025CE0091',
    room: 'B-218-B',
    expectedReturnAt: 'Today, 19:30 IST',
    overdueBy: '1h 04m',
    contact: '+91 98201 44312',
  },
  {
    id: 'GP-2026-8798',
    studentName: 'Riya Kapoor',
    rollNumber: '2026EC0152',
    room: 'A-108-A',
    expectedReturnAt: 'Today, 20:00 IST',
    overdueBy: '34m',
    contact: '+91 98114 77290',
  },
];

export const WARDEN_CHECKIN_QUEUE = [
  {
    id: 'BK-2026-4410',
    studentName: 'Nikhil Rao',
    rollNumber: '2026CS0502',
    bedCode: 'B-102-A',
    paymentRef: 'rzp_772c901',
    paidAmount: 58000,
    status: 'pending_assignment',
  },
  {
    id: 'BK-2026-4408',
    studentName: 'Tanvi Iyer',
    rollNumber: '2026BT0077',
    bedCode: 'A-104-A',
    paymentRef: 'rzp_772a814',
    paidAmount: 54000,
    status: 'pending_assignment',
  },
];

export const GUARD_PASS_DIRECTORY = {
  'jti_9a2f7c01e4': {
    verdict: 'ALLOW',
    action: 'EXIT_AUTHORIZED',
    passId: 'GP-2026-8812',
    qrJti: 'jti_9a2f7c01e4',
    studentName: 'Aarav Mehta',
    rollNumber: '2026CS0412',
    hostelRoom: 'Nilgiri B-204-A',
    destination: 'National City Library · Design Symposium',
    validUntil: 'Today, 21:30 IST',
    reason: 'Signed JWT verified · Within curfew window',
  },
  'jti_expired_401': {
    verdict: 'DENY',
    action: 'EXPIRED_WINDOW',
    passId: 'GP-2026-8610',
    qrJti: 'jti_expired_401',
    studentName: 'Pranav Nair',
    rollNumber: '2025CE0091',
    hostelRoom: 'Nilgiri B-218-B',
    destination: 'Downtown Campus Cafe',
    validUntil: 'Yesterday, 22:00 IST',
    reason: 'GatePass validity window expired 22h ago. Warden override required.',
  },
  'jti_replay_409': {
    verdict: 'DENY',
    action: 'ANTI_REPLAY_CONFLICT',
    passId: 'GP-2026-8790',
    qrJti: 'jti_replay_409',
    studentName: 'Siddharth Verma',
    rollNumber: '2025EE0044',
    hostelRoom: 'Nilgiri B-305-B',
    destination: 'Central Metro Gate',
    validUntil: 'Today, 20:00 IST',
    reason: 'Anti-replay guard triggered: EXIT already logged at Main Gate at 17:12 IST.',
  },
};

export const GUARD_ROLL_DIRECTORY = [
  {
    rollNumber: '2026CS0412',
    studentName: 'Aarav Mehta',
    hostelRoom: 'Nilgiri B-204-A',
    campusState: 'ON_CAMPUS',
    activePassId: 'GP-2026-8812',
    passStatus: 'approved',
    curfew: '21:30 IST',
    phone: '+91 98765 43210',
  },
  {
    rollNumber: '2025EE0044',
    studentName: 'Siddharth Verma',
    hostelRoom: 'Nilgiri B-305-B',
    campusState: 'OUT_OF_CAMPUS',
    activePassId: 'GP-2026-8839',
    passStatus: 'active',
    curfew: '22:00 IST',
    phone: '+91 98102 33981',
  },
  {
    rollNumber: '2025CE0091',
    studentName: 'Pranav Nair',
    hostelRoom: 'Nilgiri B-218-B',
    campusState: 'LATE_RETURN_FLAG',
    activePassId: 'GP-2026-8801',
    passStatus: 'late_alert',
    curfew: '19:30 IST (Overdue)',
    phone: '+91 98201 44312',
  },
];

export const DEMO_PROFILE = {
  id: '8f3b7c21-6c84-4e3a-9214-b610f829c012',
  universityId: 'a1000000-0000-4000-8000-000000000001',
  rollNumber: '2026CS0412',
  email: 'aarav.mehta@univ.edu',
  fullName: 'Aarav Mehta',
  phone: '+919876543210',
  gender: 'male',
  role: 'student',
  status: 'active',
  hostelId: 'Nilgiri Residence · Wing B',
  roomId: 'B-204',
  bedId: 'B-204-A',
  createdAt: '2026-08-12T09:15:00.000Z',
  updatedAt: '2026-12-08T16:40:00.000Z',
};
