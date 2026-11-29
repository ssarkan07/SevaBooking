"""
db/seed.py
----------
Idempotently seeds hospitals, departments, opd_slots, and queue_status
from backend/data/hospital_data.json into PostgreSQL.
"""

import json
from pathlib import Path
from db.database import get_conn, init_db, is_db_configured

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "hospital_data.json"


def seed_from_json() -> None:
    """Populate PostgreSQL tables with initial hospital_data.json if missing."""
    if not is_db_configured():
        return

    with open(DATA_PATH, "r", encoding="utf-8") as f:
        seed = json.load(f)

    meta = seed["meta"]
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO hospitals (name, timings)
                VALUES (%s, %s)
                ON CONFLICT (name) DO UPDATE SET timings = EXCLUDED.timings
                RETURNING id
                """,
                (meta["hospital"], meta["timings"]),
            )
            hospital_id = cur.fetchone()["id"]

            dept_ids: dict[str, int] = {}
            for dept_name, info in seed["departments"].items():
                cur.execute(
                    """
                    INSERT INTO departments (
                        hospital_id, name, room, time, doctor, icon,
                        hi_name, mr_name, hi_spoken, mr_spoken
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (name) DO UPDATE SET
                        room = EXCLUDED.room,
                        time = EXCLUDED.time,
                        doctor = EXCLUDED.doctor,
                        icon = EXCLUDED.icon,
                        hi_name = EXCLUDED.hi_name,
                        mr_name = EXCLUDED.mr_name,
                        hi_spoken = EXCLUDED.hi_spoken,
                        mr_spoken = EXCLUDED.mr_spoken
                    RETURNING id
                    """,
                    (
                        hospital_id,
                        dept_name,
                        info["room"],
                        info["time"],
                        info.get("doctor", "Duty Doctor"),
                        info.get("icon"),
                        info.get("hi_name"),
                        info.get("mr_name"),
                        info.get("hi_spoken"),
                        info.get("mr_spoken"),
                    ),
                )
                dept_ids[dept_name] = cur.fetchone()["id"]

            for dept_name, day_map in seed["slots"].items():
                dept_id = dept_ids.get(dept_name)
                if not dept_id:
                    continue
                for slot_date, slot in day_map.items():
                    cur.execute(
                        """
                        INSERT INTO opd_slots (department_id, slot_date, total, booked, next_token)
                        VALUES (%s, %s, %s, %s, %s)
                        ON CONFLICT (department_id, slot_date) DO NOTHING
                        """,
                        (
                            dept_id,
                            slot_date,
                            slot["total"],
                            slot["booked"],
                            slot["next_token"],
                        ),
                    )

            for dept_name, q in seed["queue"].items():
                dept_id = dept_ids.get(dept_name)
                if not dept_id:
                    continue
                cur.execute(
                    """
                    INSERT INTO queue_status (department_id, current_token, avg_min_per_token)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (department_id) DO NOTHING
                    """,
                    (dept_id, q["current_token"], q["avg_min_per_token"]),
                )

        conn.commit()


if __name__ == "__main__":
    from dotenv import load_dotenv

    load_dotenv()
    init_db()
    seed_from_json()
    print("SevaBooking PostgreSQL schema initialized and seeded.")
