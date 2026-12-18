-- DDD Hotel Room Reservation System - PostgreSQL Schema (Idempotent)

CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(64) PRIMARY KEY,
  room_number VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('STANDARD', 'DELUXE', 'SUITE')),
  capacity INTEGER NOT NULL CHECK (capacity >= 1),
  price_per_night NUMERIC(10, 2) NOT NULL CHECK (price_per_night >= 0),
  currency VARCHAR(3) NOT NULL DEFAULT 'TRY' CHECK (currency = 'TRY'),
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservations (
  id VARCHAR(64) PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
  room_number VARCHAR(20) NOT NULL,
  room_name VARCHAR(150) NOT NULL,
  room_type VARCHAR(20) NOT NULL CHECK (room_type IN ('STANDARD', 'DELUXE', 'SUITE')),
  guest_name VARCHAR(150) NOT NULL,
  guest_email VARCHAR(254) NOT NULL,
  guest_phone VARCHAR(40) NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  guest_count INTEGER NOT NULL CHECK (guest_count >= 1),
  total_price NUMERIC(12, 2) NOT NULL CHECK (total_price >= 0),
  currency VARCHAR(3) NOT NULL DEFAULT 'TRY' CHECK (currency = 'TRY'),
  status VARCHAR(20) NOT NULL CHECK (status IN ('CONFIRMED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL,
  cancelled_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_reservations_date_order CHECK (check_out > check_in),
  CONSTRAINT chk_reservations_max_stay CHECK ((check_out - check_in) <= 30)
);

ALTER TABLE reservations ADD COLUMN IF NOT EXISTS owner_id VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_reservations_room_status_dates
  ON reservations (room_id, status, check_in, check_out);

CREATE INDEX IF NOT EXISTS idx_reservations_status_created_at
  ON reservations (status, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  event_name VARCHAR(80) NOT NULL,
  reservation_id VARCHAR(64) NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  recipient_email VARCHAR(254) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL,
  channel VARCHAR(40) NOT NULL DEFAULT 'EMAIL_SIMULATION'
);

CREATE INDEX IF NOT EXISTS idx_notifications_sent_at
  ON notifications (sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_reservation_id
  ON notifications (reservation_id);
