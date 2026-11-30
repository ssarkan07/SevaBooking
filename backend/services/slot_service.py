"""
services/slot_service.py
------------------------
Manages hospital metadata, slot availability, atomic token booking,
patient/appointment persistence, and live queue ETA calculations.

Uses PostgreSQL (Firebase Data Connect / Cloud SQL) when DATABASE_URL is
configured, with an automatic in-memory fallback from hospital_data.json
when DATABASE_URL is unset.
"""

import copy
import json
import uuid
from pathlib import Path
from db.database import get_conn, is_db_configured

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "hospital_data.json"

with open(DATA_PATH, "r", encoding="utf-8") as f:
    _SEED_DATA: dict = json.load(f)

# In-memory fallback / metadata reference
_SESSION_DATA: dict = copy.deepcopy(_SEED_DATA)


def _resolve_day_date(day_key: str) -> str | None:
    """Resolve 'today' / 'tomorrow' / 'day_after' or ISO date to a valid date string."""
    days_map = _SESSION_DATA["meta"]["days"]
    key = day_key.strip().lower()
    if key in days_map:
        return days_map[key]
    if key in days_map.values():
        return key
    return None


def get_all_departments() -> dict:
    """Return metadata for all departments from PostgreSQL or fallback JSON."""
    if not is_db_configured():
        return _SESSION_DATA["departments"]

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT name, room, time, doctor, icon, hi_name, mr_name, hi_spoken, mr_spoken
            FROM departments
            ORDER BY id
            """
        )
        rows = cur.fetchall()

    if not rows:
        return _SESSION_DATA["departments"]

    return {
        row["name"]: {
            "room": row["room"],
            "time": row["time"],
            "doctor": row["doctor"],
            "icon": row["icon"],
            "hi_name": row["hi_name"],
            "mr_name": row["mr_name"],
            "hi_spoken": row["hi_spoken"],
            "mr_spoken": row["mr_spoken"],
        }
        for row in rows
    }


def get_next_available_slot(dept: str, day_key: str) -> dict | None:
    """Return slot availability, next token, room, and time for a dept + day."""
    day_date = _resolve_day_date(day_key)
    if not day_date:
        return None

    if not is_db_configured():
        dept_info = _SESSION_DATA["departments"].get(dept)
        slot = _SESSION_DATA["slots"].get(dept, {}).get(day_date)
        if not dept_info or not slot:
            return None
        available = max(0, slot["total"] - slot["booked"])
        return {
            "department": dept,
            "day": day_key,
            "date": day_date,
            "available": available,
            "total": slot["total"],
            "booked": slot["booked"],
            "next_token": slot["next_token"] if available > 0 else None,
            "room": dept_info["room"],
            "time": dept_info["time"],
            "doctor": dept_info.get("doctor", "Duty Doctor"),
            "hospital": _SESSION_DATA["meta"]["hospital"],
        }

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.name AS department, d.room, d.time, d.doctor,
                   h.name AS hospital,
                   s.total, s.booked, s.next_token
            FROM opd_slots s
            JOIN departments d ON d.id = s.department_id
            JOIN hospitals h ON h.id = d.hospital_id
            WHERE d.name = %s AND s.slot_date = %s::date
            """,
            (dept, day_date),
        )
        row = cur.fetchone()

    if not row:
        return None

    available = max(0, row["total"] - row["booked"])
    return {
        "department": row["department"],
        "day": day_key,
        "date": day_date,
        "available": available,
        "total": row["total"],
        "booked": row["booked"],
        "next_token": row["next_token"] if available > 0 else None,
        "room": row["room"],
        "time": row["time"],
        "doctor": row["doctor"],
        "hospital": row["hospital"],
    }


def book_slot(
    dept: str,
    day_key: str,
    name: str,
    age: str,
    symptoms_text: str = "",
    preferred_lang: str = "hi-IN",
    device_id: str = "",
    mobile_number: str = "",
) -> dict | None:
    """Atomically reserve a guaranteed-unique token and persist patient + appointment."""
    day_date = _resolve_day_date(day_key)
    if not day_date:
        return None

    clean_name = name.strip()
    clean_age = str(age).strip()
    clean_device = device_id.strip() or None
    clean_mobile = mobile_number.strip() or None

    if not is_db_configured():
        dept_info = _SESSION_DATA["departments"].get(dept)
        slot = _SESSION_DATA["slots"].get(dept, {}).get(day_date)
        if not dept_info or not slot or slot["booked"] >= slot["total"]:
            return None

        queue_current = _SESSION_DATA["queue"].get(dept, {}).get("current_token", 0)
        global_next = _SESSION_DATA.get("_global_next_token", 1)
        assigned_token = max(slot["next_token"], queue_current + 1, global_next)
        _SESSION_DATA["_global_next_token"] = assigned_token + 1
        slot["booked"] += 1
        slot["next_token"] = assigned_token + 1
        booking_ref = f"SB-{day_date.replace('-', '')}-{assigned_token:04d}-{uuid.uuid4().hex[:4].upper()}"

        return {
            "token": assigned_token,
            "booking_ref": booking_ref,
            "department": dept,
            "day": day_key,
            "date": day_date,
            "time": dept_info["time"],
            "room": dept_info["room"],
            "doctor": dept_info.get("doctor", "Duty Doctor"),
            "hospital": _SESSION_DATA["meta"]["hospital"],
            "patient_name": clean_name,
            "patient_age": clean_age,
            "hi_spoken": dept_info["hi_spoken"],
            "mr_spoken": dept_info["mr_spoken"],
        }

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s.id AS slot_id, s.total, s.booked, s.next_token,
                       d.id AS department_id, d.hospital_id, d.room, d.time,
                       d.doctor, d.hi_spoken, d.mr_spoken,
                       h.name AS hospital
                FROM opd_slots s
                JOIN departments d ON d.id = s.department_id
                JOIN hospitals h ON h.id = d.hospital_id
                WHERE d.name = %s AND s.slot_date = %s::date
                FOR UPDATE OF s
                """,
                (dept, day_date),
            )
            row = cur.fetchone()
            if not row or row["booked"] >= row["total"]:
                conn.rollback()
                return None

            cur.execute(
                """
                SELECT COALESCE((SELECT MAX(token_number) FROM appointments), 0) + 1 AS global_next,
                       COALESCE((SELECT current_token FROM queue_status WHERE department_id = %s), 0) + 1 AS queue_next
                """,
                (row["department_id"],),
            )
            seq = cur.fetchone()
            assigned_token = max(row["next_token"], seq["global_next"], seq["queue_next"])
            booking_ref = (
                f"SB-{day_date.replace('-', '')}-{assigned_token:04d}-"
                f"{uuid.uuid4().hex[:4].upper()}"
            )

            cur.execute(
                """
                UPDATE opd_slots
                SET booked = booked + 1, next_token = %s
                WHERE id = %s
                """,
                (assigned_token + 1, row["slot_id"]),
            )

            cur.execute(
                """
                INSERT INTO patients (name, age, preferred_lang, device_id, mobile_number)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
                """,
                (clean_name, clean_age, preferred_lang, clean_device, clean_mobile),
            )
            patient_id = cur.fetchone()["id"]

            cur.execute(
                """
                INSERT INTO appointments (
                    patient_id, hospital_id, department_id,
                    slot_date, day_key, token_number, booking_ref,
                    device_id, mobile_number, symptoms_text, status
                )
                VALUES (%s, %s, %s, %s::date, %s, %s, %s, %s, %s, %s, 'booked')
                RETURNING id
                """,
                (
                    patient_id,
                    row["hospital_id"],
                    row["department_id"],
                    day_date,
                    day_key,
                    assigned_token,
                    booking_ref,
                    clean_device,
                    clean_mobile,
                    symptoms_text.strip() or None,
                ),
            )
            appointment_id = cur.fetchone()["id"]

        conn.commit()

    return {
        "appointment_id": appointment_id,
        "patient_id": patient_id,
        "token": assigned_token,
        "booking_ref": booking_ref,
        "department": dept,
        "day": day_key,
        "date": day_date,
        "time": row["time"],
        "room": row["room"],
        "doctor": row["doctor"],
        "hospital": row["hospital"],
        "patient_name": clean_name,
        "patient_age": clean_age,
        "hi_spoken": row["hi_spoken"],
        "mr_spoken": row["mr_spoken"],
    }


def get_appointments_by_device_or_mobile(
    device_id: str = "",
    mobile_number: str = "",
    limit: int = 10,
) -> dict:
    """Return upcoming and recent appointments for a device_id or mobile_number."""
    clean_device = device_id.strip()
    clean_mobile = mobile_number.strip()
    if not is_db_configured() or (not clean_device and not clean_mobile):
        return {"upcoming": [], "recent": []}

    where_clauses = []
    params: list = []
    if clean_device:
        where_clauses.append("a.device_id = %s")
        params.append(clean_device)
    if clean_mobile:
        where_clauses.append("a.mobile_number = %s")
        params.append(clean_mobile)

    where_sql = " OR ".join(where_clauses)
    params.append(limit)

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT a.id AS appointment_id,
                   a.booking_ref,
                   a.token_number AS token,
                   a.slot_date::text AS date,
                   a.day_key AS day,
                   a.status,
                   a.created_at::text AS created_at,
                   d.name AS department,
                   d.hi_name,
                   d.room,
                   d.time,
                   d.doctor,
                   h.name AS hospital,
                   p.name AS patient_name,
                   p.age AS patient_age
            FROM appointments a
            JOIN patients p ON p.id = a.patient_id
            JOIN departments d ON d.id = a.department_id
            JOIN hospitals h ON h.id = a.hospital_id
            WHERE {where_sql}
            ORDER BY a.slot_date DESC, a.created_at DESC
            LIMIT %s
            """,
            tuple(params),
        )
        rows = cur.fetchall()

    today_iso = _SESSION_DATA["meta"]["days"]["today"]
    upcoming = [r for r in rows if r["date"] >= today_iso]
    recent = [r for r in rows if r["date"] < today_iso]
    upcoming.sort(key=lambda r: (r["date"], r["token"]))
    return {"upcoming": upcoming, "recent": recent}


def get_queue_status(dept: str, your_token: int | None = None) -> dict | None:
    """Calculate current token and estimated wait time in minutes."""
    if not is_db_configured():
        q = _SESSION_DATA["queue"].get(dept)
        dept_info = _SESSION_DATA["departments"].get(dept)
        if not q or not dept_info:
            return None
        current = q["current_token"]
        avg_min = q["avg_min_per_token"]
        room = dept_info["room"]
    else:
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT d.room, q.current_token, q.avg_min_per_token
                FROM queue_status q
                JOIN departments d ON d.id = q.department_id
                WHERE d.name = %s
                """,
                (dept,),
            )
            row = cur.fetchone()
        if not row:
            return None
        current = row["current_token"]
        avg_min = row["avg_min_per_token"]
        room = row["room"]

    target_token = your_token if your_token is not None else (current + 10)
    tokens_ahead = max(0, target_token - current)
    eta_minutes = tokens_ahead * avg_min

    return {
        "department": dept,
        "room": room,
        "current_token": current,
        "your_token": target_token,
        "tokens_ahead": tokens_ahead,
        "avg_min_per_token": avg_min,
        "eta_minutes": eta_minutes,
    }
