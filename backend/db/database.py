"""
db/database.py
--------------
PostgreSQL connection pool and schema initialization for SevaBooking
(Supabase / standard PostgreSQL).
"""

import os
from contextlib import contextmanager
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool: ConnectionPool | None = None

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS hospitals (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    timings TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    hospital_id INT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    name TEXT UNIQUE NOT NULL,
    room INT NOT NULL,
    time TEXT NOT NULL,
    doctor TEXT NOT NULL,
    icon TEXT,
    hi_name TEXT,
    mr_name TEXT,
    hi_spoken TEXT,
    mr_spoken TEXT
);

CREATE TABLE IF NOT EXISTS opd_slots (
    id SERIAL PRIMARY KEY,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    total INT NOT NULL DEFAULT 40,
    booked INT NOT NULL DEFAULT 0,
    next_token INT NOT NULL DEFAULT 1,
    UNIQUE (department_id, slot_date)
);

CREATE TABLE IF NOT EXISTS queue_status (
    id SERIAL PRIMARY KEY,
    department_id INT UNIQUE NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    current_token INT NOT NULL DEFAULT 1,
    avg_min_per_token INT NOT NULL DEFAULT 5,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patients (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    age TEXT NOT NULL,
    preferred_lang TEXT NOT NULL DEFAULT 'hi-IN',
    device_id TEXT,
    mobile_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    hospital_id INT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    department_id INT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    day_key TEXT NOT NULL,
    token_number INT NOT NULL,
    booking_ref TEXT,
    device_id TEXT,
    mobile_number TEXT,
    symptoms_text TEXT,
    status TEXT NOT NULL DEFAULT 'booked',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (department_id, slot_date, token_number)
);

ALTER TABLE patients ADD COLUMN IF NOT EXISTS device_id TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS mobile_number TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booking_ref TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS device_id TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS mobile_number TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_dept_date_token
    ON appointments (department_id, slot_date, token_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_booking_ref
    ON appointments (booking_ref) WHERE booking_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_appointments_device_id
    ON appointments (device_id) WHERE device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_appointments_mobile_number
    ON appointments (mobile_number) WHERE mobile_number IS NOT NULL;
"""


def get_database_url() -> str:
    """Return configured PostgreSQL connection URL from environment."""
    return os.getenv("DATABASE_URL", "").strip()


def is_db_configured() -> bool:
    """Return True when DATABASE_URL is set."""
    return bool(get_database_url())


def get_pool() -> ConnectionPool:
    """Lazily create and return the shared psycopg ConnectionPool."""
    global _pool
    if _pool is None:
        url = get_database_url()
        if not url:
            raise RuntimeError("DATABASE_URL is not configured.")
        _pool = ConnectionPool(
            conninfo=url,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row, "prepare_threshold": None},
        )
    return _pool


def close_pool() -> None:
    """Close the PostgreSQL connection pool on application shutdown."""
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def get_conn():
    """Yield a pooled PostgreSQL connection."""
    pool = get_pool()
    with pool.connection() as conn:
        yield conn


def init_db() -> None:
    """Create all SevaBooking tables if they do not already exist."""
    if not is_db_configured():
        return
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(SCHEMA_SQL)
        conn.commit()
