import crypto from 'node:crypto';

/**
 * In-Memory Relational Parity Store.
 * Mirrors DOCS/schema.sql tables, constraints, partial unique indexes,
 * and serialized transaction semantics when PostgreSQL is offline or in test mode.
 */
class MemoryStore {
  constructor() {
    this.reset();
    this._txChain = Promise.resolve();
  }

  reset() {
    this.universities = new Map();
    this.hostels = new Map();
    this.floors = new Map();
    this.rooms = new Map();
    this.beds = new Map();

    this.users = new Map();
    this.refreshTokens = new Map();
    this.wardenHostelAssignments = new Map();
    this.wardenAlertPrefs = new Map();

    this.bookingRounds = new Map();
    this.feeStructures = new Map();
    this.bookings = new Map();
    this.bookingEvents = [];
    this._bookingEventSeq = 1;

    this.payments = new Map();
    this.dues = new Map();
    this.duePayments = new Map();

    this.gatepassRules = new Map();
    this.holidays = new Map();
    this.gatepasses = new Map();
    this.scans = [];
    this._scanSeq = 1;

    this.conversations = new Map();
    this.messages = [];
    this._messageSeq = 1;

    this.notifications = [];
    this._notificationSeq = 1;
    this.notificationPreferences = new Map();

    this.auditLogs = [];
    this._auditSeq = 1;

    this.purgeQueue = [];
    this._purgeSeq = 1;

    this.seeded = false;
  }

  /**
   * Snapshot & restore for atomic rollback in memory transactions.
   */
  _snapshot() {
    const cloneMap = (m) => {
      const copy = new Map();
      for (const [k, v] of m.entries()) {
        copy.set(k, structuredClone(v));
      }
      return copy;
    };

    return {
      universities: cloneMap(this.universities),
      hostels: cloneMap(this.hostels),
      floors: cloneMap(this.floors),
      rooms: cloneMap(this.rooms),
      beds: cloneMap(this.beds),
      users: cloneMap(this.users),
      refreshTokens: cloneMap(this.refreshTokens),
      wardenHostelAssignments: cloneMap(this.wardenHostelAssignments),
      wardenAlertPrefs: cloneMap(this.wardenAlertPrefs),
      bookingRounds: cloneMap(this.bookingRounds),
      feeStructures: cloneMap(this.feeStructures),
      bookings: cloneMap(this.bookings),
      bookingEvents: structuredClone(this.bookingEvents),
      _bookingEventSeq: this._bookingEventSeq,
      payments: cloneMap(this.payments),
      dues: cloneMap(this.dues),
      duePayments: cloneMap(this.duePayments),
      gatepassRules: cloneMap(this.gatepassRules),
      holidays: cloneMap(this.holidays),
      gatepasses: cloneMap(this.gatepasses),
      scans: structuredClone(this.scans),
      _scanSeq: this._scanSeq,
      conversations: cloneMap(this.conversations),
      messages: structuredClone(this.messages),
      _messageSeq: this._messageSeq,
      notifications: structuredClone(this.notifications),
      _notificationSeq: this._notificationSeq,
      notificationPreferences: cloneMap(this.notificationPreferences),
      auditLogs: structuredClone(this.auditLogs),
      _auditSeq: this._auditSeq,
      purgeQueue: structuredClone(this.purgeQueue),
      _purgeSeq: this._purgeSeq,
      seeded: this.seeded,
    };
  }

  _restore(snap) {
    Object.assign(this, snap);
  }

  /**
   * Execute an atomic serialized transaction with rollback on error.
   * Ensures concurrency safety (e.g. 500 concurrent bed lock attempts -> 1 winner).
   */
  runTransaction(fn) {
    const exec = async () => {
      const snap = this._snapshot();
      try {
        return await fn(this);
      } catch (err) {
        this._restore(snap);
        throw err;
      }
    };

    const next = this._txChain.then(exec, exec);
    this._txChain = next.catch(() => {});
    return next;
  }

  nextId() {
    return crypto.randomUUID();
  }
}

export const memoryStore = new MemoryStore();
export default memoryStore;
