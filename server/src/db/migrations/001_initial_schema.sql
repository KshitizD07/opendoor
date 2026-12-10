-- ============================================================================
-- Hostel Management & GatePass — PostgreSQL Schema v1
-- Source of truth: DOCS/schema.sql
-- Targets: PostgreSQL 15+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ============================================================================
-- ENUMS (state machines)
-- ============================================================================

DO $$ BEGIN CREATE TYPE user_role            AS ENUM ('student', 'warden', 'guard', 'super_admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE user_status          AS ENUM ('pending_verification', 'active', 'suspended', 'departed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE hostel_type          AS ENUM ('boys', 'girls'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE room_type            AS ENUM ('double', 'triple'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE bed_status           AS ENUM ('available', 'soft_locked', 'pending_assignment', 'assigned', 'blocked'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE booking_status       AS ENUM ('soft_locked', 'payment_pending', 'pending_assignment', 'assigned', 'released', 'expired', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE round_type           AS ENUM ('semester', 'room_change'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_status       AS ENUM ('created', 'authorized', 'captured', 'failed', 'refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_purpose      AS ENUM ('hostel_fee', 'misc_due'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE due_type             AS ENUM ('hostel_fee', 'fine', 'deposit', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE due_status           AS ENUM ('pending', 'paid', 'waived', 'void'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE gatepass_status      AS ENUM ('pending', 'approved', 'active', 'returned', 'rejected', 'expired', 'cancelled', 'no_show', 'extension_requested'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE scan_direction       AS ENUM ('exit', 'entry'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE scan_mode            AS ENUM ('qr', 'manual'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE scan_sync_status     AS ENUM ('pending', 'synced', 'conflict'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE notification_channel AS ENUM ('push', 'email', 'both'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE conv_subject_type    AS ENUM ('gatepass_extension', 'fine_dispute', 'general'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE day_class            AS ENUM ('weekday', 'weekend', 'holiday'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 1. IDENTITY & HOSTEL STRUCTURE
-- ============================================================================

CREATE TABLE IF NOT EXISTS universities (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hostels (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id   uuid NOT NULL REFERENCES universities(id),
    name            text NOT NULL,
    type            hostel_type NOT NULL,
    address         text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (university_id, name)
);

CREATE TABLE IF NOT EXISTS floors (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hostel_id       uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
    floor_number    int  NOT NULL CHECK (floor_number > 0),
    UNIQUE (hostel_id, floor_number)
);

CREATE TABLE IF NOT EXISTS rooms (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    floor_id        uuid NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    hostel_id       uuid NOT NULL REFERENCES hostels(id),
    room_number     text NOT NULL,
    type            room_type NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (floor_id, room_number)
);

CREATE TABLE IF NOT EXISTS beds (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id            uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    hostel_id          uuid NOT NULL REFERENCES hostels(id),
    label              text NOT NULL,
    status             bed_status NOT NULL DEFAULT 'available',
    current_booking_id uuid,
    updated_at         timestamptz NOT NULL DEFAULT now(),
    UNIQUE (room_id, label)
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_bed
    ON beds (id) WHERE status IN ('soft_locked', 'pending_assignment', 'assigned');

CREATE TABLE IF NOT EXISTS users (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id    uuid NOT NULL REFERENCES universities(id),
    roll_number      text NOT NULL,
    email            citext NOT NULL,
    phone            text,
    full_name        text NOT NULL,
    password_hash    text NOT NULL,
    role             user_role  NOT NULL,
    status           user_status NOT NULL DEFAULT 'pending_verification',
    photo_url        text,
    gender           text,
    hostel_id        uuid REFERENCES hostels(id),
    room_id          uuid REFERENCES rooms(id),
    bed_id           uuid REFERENCES beds(id),
    token_version    int NOT NULL DEFAULT 1,
    totp_secret      text,
    totp_enabled     boolean NOT NULL DEFAULT false,
    reset_token_hash text,
    reset_expires_at timestamptz,
    departed_at      timestamptz,
    purge_after      timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (university_id, roll_number),
    UNIQUE (university_id, email)
);

CREATE INDEX IF NOT EXISTS users_status_idx ON users (status) WHERE status = 'pending_verification';
CREATE INDEX IF NOT EXISTS users_hostel_idx ON users (hostel_id);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_hash  text PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  timestamptz NOT NULL,
    device_id   text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens (user_id);

CREATE TABLE IF NOT EXISTS warden_hostel_assignments (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    warden_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id   uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
    start_date  date NOT NULL,
    end_date    date NOT NULL,
    is_acting   boolean NOT NULL DEFAULT false,
    assigned_by uuid NOT NULL REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS wha_warden_idx ON warden_hostel_assignments (warden_id);
CREATE INDEX IF NOT EXISTS wha_hostel_idx ON warden_hostel_assignments (hostel_id);

CREATE TABLE IF NOT EXISTS warden_alert_prefs (
    warden_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    grace_minutes int NOT NULL DEFAULT 30 CHECK (grace_minutes >= 0),
    criteria      jsonb NOT NULL DEFAULT '{}',
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. BOOKING ROUNDS, FEE STRUCTURES, BOOKINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS booking_rounds (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type                     round_type NOT NULL,
    name                     text NOT NULL,
    starts_at                timestamptz NOT NULL,
    ends_at                  timestamptz NOT NULL,
    verification_deadline    timestamptz NOT NULL,
    collect_payment          boolean NOT NULL DEFAULT true,
    is_payment_step_required boolean NOT NULL DEFAULT true,
    created_by               uuid NOT NULL REFERENCES users(id),
    created_at               timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at),
    CHECK (verification_deadline >= ends_at)
);

CREATE TABLE IF NOT EXISTS fee_structures (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    round_id     uuid NOT NULL REFERENCES booking_rounds(id) ON DELETE CASCADE,
    hostel_id    uuid NOT NULL REFERENCES hostels(id),
    room_type    room_type NOT NULL,
    amount_paise bigint NOT NULL CHECK (amount_paise > 0),
    UNIQUE (round_id, hostel_id, room_type)
);

CREATE TABLE IF NOT EXISTS bookings (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    round_id            uuid NOT NULL REFERENCES booking_rounds(id),
    student_id          uuid NOT NULL REFERENCES users(id),
    hostel_id           uuid NOT NULL REFERENCES hostels(id),
    bed_id              uuid NOT NULL REFERENCES beds(id),
    roommate_preference text,
    status              booking_status NOT NULL DEFAULT 'soft_locked',
    locked_at           timestamptz NOT NULL DEFAULT now(),
    lock_expires_at     timestamptz NOT NULL,
    lock_extended_once  boolean NOT NULL DEFAULT false,
    payment_id          uuid,
    assigned_at         timestamptz,
    verified_by         uuid REFERENCES users(id),
    verification_note   text,
    released_at         timestamptz,
    release_reason      text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_student
    ON bookings (student_id)
    WHERE status IN ('soft_locked', 'payment_pending', 'pending_assignment', 'assigned');

CREATE INDEX IF NOT EXISTS bookings_bed_idx    ON bookings (bed_id);
CREATE INDEX IF NOT EXISTS bookings_round_idx  ON bookings (round_id, status);
CREATE INDEX IF NOT EXISTS bookings_expiry_idx ON bookings (lock_expires_at)
    WHERE status IN ('soft_locked', 'payment_pending');

DO $$ BEGIN
    ALTER TABLE beds
        ADD CONSTRAINT beds_current_booking_fk
        FOREIGN KEY (current_booking_id) REFERENCES bookings(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS booking_events (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    from_status booking_status,
    to_status   booking_status NOT NULL,
    actor_id    uuid REFERENCES users(id),
    actor_label text NOT NULL DEFAULT 'system',
    meta        jsonb NOT NULL DEFAULT '{}',
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS booking_events_booking_idx ON booking_events (booking_id, created_at);

-- ============================================================================
-- 3. PAYMENTS (Razorpay) & DUES
-- ============================================================================

CREATE TABLE IF NOT EXISTS payments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id          uuid NOT NULL REFERENCES users(id),
    due_id              uuid,
    booking_id          uuid REFERENCES bookings(id),
    purpose             payment_purpose NOT NULL,
    amount_paise        bigint NOT NULL CHECK (amount_paise > 0),
    currency            char(3) NOT NULL DEFAULT 'INR',
    status              payment_status NOT NULL DEFAULT 'created',
    razorpay_order_id   text UNIQUE,
    razorpay_payment_id text UNIQUE,
    razorpay_signature  text,
    method              text,
    receipt_url         text,
    failure_reason      text,
    idempotency_key     text UNIQUE,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payments_student_idx ON payments (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_status_idx  ON payments (status) WHERE status = 'created';

CREATE TABLE IF NOT EXISTS dues (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id       uuid NOT NULL REFERENCES users(id),
    type             due_type NOT NULL,
    description      text NOT NULL,
    amount_paise     bigint NOT NULL CHECK (amount_paise > 0),
    due_date         date,
    status           due_status NOT NULL DEFAULT 'pending',
    booking_id       uuid REFERENCES bookings(id),
    created_by       uuid NOT NULL REFERENCES users(id),
    dispute_status   text,
    dispute_reason   text,
    dispute_response text,
    resolved_by      uuid REFERENCES users(id),
    resolved_at      timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dues_student_idx ON dues (student_id, status);

CREATE TABLE IF NOT EXISTS due_payments (
    due_id       uuid NOT NULL REFERENCES dues(id) ON DELETE CASCADE,
    payment_id   uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    amount_paise bigint NOT NULL CHECK (amount_paise > 0),
    PRIMARY KEY (due_id, payment_id)
);

-- ============================================================================
-- 4. GATEPASS SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS gatepass_rules (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hostel_id      uuid REFERENCES hostels(id) ON DELETE CASCADE,
    day_class      day_class NOT NULL,
    pass_free_from time,
    pass_free_to   time,
    updated_by     uuid REFERENCES users(id),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (hostel_id, day_class)
);

CREATE TABLE IF NOT EXISTS holidays (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date       date NOT NULL,
    name       text NOT NULL,
    hostel_id  uuid REFERENCES hostels(id) ON DELETE CASCADE,
    created_by uuid NOT NULL REFERENCES users(id),
    UNIQUE (date, hostel_id)
);

CREATE TABLE IF NOT EXISTS gatepasses (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id              uuid NOT NULL REFERENCES users(id),
    hostel_id               uuid NOT NULL REFERENCES hostels(id),
    destination             text,
    reason                  text NOT NULL,
    expected_exit_at        timestamptz NOT NULL,
    expected_return_at      timestamptz NOT NULL,
    approved_return_at      timestamptz,
    status                  gatepass_status NOT NULL DEFAULT 'pending',
    decided_by              uuid REFERENCES users(id),
    decided_at              timestamptz,
    decision_note           text,
    qr_jti                  uuid UNIQUE DEFAULT gen_random_uuid(),
    qr_secret_version       int NOT NULL DEFAULT 1,
    valid_from              timestamptz,
    valid_until             timestamptz,
    qr_expires_at           timestamptz,
    extension_grace_minutes int,
    requested_return_at     timestamptz,
    version                 int NOT NULL DEFAULT 1,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    CHECK (expected_return_at > expected_exit_at)
);

CREATE INDEX IF NOT EXISTS gatepass_queue_idx   ON gatepasses (status, hostel_id) WHERE status IN ('pending', 'extension_requested');
CREATE INDEX IF NOT EXISTS gatepass_student_idx ON gatepasses (student_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS one_live_gatepass_per_student
    ON gatepasses (student_id)
    WHERE status IN ('approved', 'active', 'extension_requested');

CREATE TABLE IF NOT EXISTS scans (
    id                     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gatepass_id            uuid REFERENCES gatepasses(id),
    student_id             uuid NOT NULL REFERENCES users(id),
    direction              scan_direction NOT NULL,
    scanned_at             timestamptz NOT NULL DEFAULT now(),
    gate_name              text NOT NULL,
    guard_id               uuid NOT NULL REFERENCES users(id),
    mode                   scan_mode NOT NULL DEFAULT 'qr',
    device_id              text NOT NULL,
    client_scan_id         text NOT NULL,
    sync_status            scan_sync_status NOT NULL DEFAULT 'synced',
    synced_at              timestamptz,
    replay_flagged         boolean NOT NULL DEFAULT false,
    manual_reason          text,
    manual_warden_notified boolean NOT NULL DEFAULT false,
    UNIQUE (device_id, client_scan_id)
);

CREATE INDEX IF NOT EXISTS scans_student_idx  ON scans (student_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS scans_gatepass_idx ON scans (gatepass_id, scanned_at);
CREATE INDEX IF NOT EXISTS scans_pending_idx  ON scans (sync_status) WHERE sync_status = 'pending';

-- ============================================================================
-- 5. MESSAGING
-- ============================================================================

CREATE TABLE IF NOT EXISTS conversations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id      uuid NOT NULL REFERENCES users(id),
    warden_id       uuid NOT NULL REFERENCES users(id),
    subject_type    conv_subject_type NOT NULL,
    subject_id      uuid,
    created_at      timestamptz NOT NULL DEFAULT now(),
    last_message_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       uuid NOT NULL REFERENCES users(id),
    body            text NOT NULL,
    sent_at         timestamptz NOT NULL DEFAULT now(),
    read_at         timestamptz
);

CREATE INDEX IF NOT EXISTS messages_conv_idx ON messages (conversation_id, sent_at);

-- ============================================================================
-- 6. NOTIFICATIONS & PREFERENCES
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
    id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type    text NOT NULL,
    title   text NOT NULL,
    body    text NOT NULL,
    channel notification_channel NOT NULL DEFAULT 'both',
    data    jsonb NOT NULL DEFAULT '{}',
    sent_at timestamptz NOT NULL DEFAULT now(),
    read_at timestamptz
);

CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id             uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_notifications boolean NOT NULL DEFAULT true,
    push_notifications  boolean NOT NULL DEFAULT true,
    gatepass_updates    boolean NOT NULL DEFAULT true,
    due_alerts          boolean NOT NULL DEFAULT true,
    emergency_alerts    boolean NOT NULL DEFAULT true,
    announcements       boolean NOT NULL DEFAULT true,
    channel             notification_channel NOT NULL DEFAULT 'both',
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7. AUDIT LOG
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id         uuid REFERENCES users(id),
    actor_role       user_role,
    actor_name       text,
    action           text NOT NULL,
    entity_type      text NOT NULL,
    entity_id        text NOT NULL,
    before_json      jsonb,
    after_json       jsonb,
    is_manual_action boolean NOT NULL DEFAULT false,
    ip_address       inet,
    user_agent       text,
    created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_entity_idx ON audit_logs (entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS audit_actor_idx  ON audit_logs (actor_id, created_at);
CREATE INDEX IF NOT EXISTS audit_manual_idx ON audit_logs (created_at) WHERE is_manual_action;

-- ============================================================================
-- 8. SYSTEM / RETENTION
-- ============================================================================

CREATE TABLE IF NOT EXISTS purge_queue (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     uuid NOT NULL,
    purge_after timestamptz NOT NULL,
    purged_at   timestamptz,
    purged_by   text NOT NULL DEFAULT 'system'
);

CREATE INDEX IF NOT EXISTS purge_queue_due_idx ON purge_queue (purge_after) WHERE purged_at IS NULL;

-- ============================================================================
-- HELPER: updated_at trigger
-- ============================================================================

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated      ON users;
DROP TRIGGER IF EXISTS trg_beds_updated       ON beds;
DROP TRIGGER IF EXISTS trg_bookings_updated   ON bookings;
DROP TRIGGER IF EXISTS trg_payments_updated   ON payments;
DROP TRIGGER IF EXISTS trg_dues_updated       ON dues;
DROP TRIGGER IF EXISTS trg_gatepasses_updated ON gatepasses;

CREATE TRIGGER trg_users_updated      BEFORE UPDATE ON users      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_beds_updated       BEFORE UPDATE ON beds       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_bookings_updated   BEFORE UPDATE ON bookings   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated   BEFORE UPDATE ON payments   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_dues_updated       BEFORE UPDATE ON dues       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_gatepasses_updated BEFORE UPDATE ON gatepasses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
