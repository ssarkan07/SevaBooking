"""
routers/booking.py — OPD triage, slot lookup, and appointment booking
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from services.slot_service import (
    book_slot,
    get_all_departments,
    get_appointments_by_device_or_mobile,
    get_next_available_slot,
    _SESSION_DATA,
)
from services.symptom_mapper import classify_message

router = APIRouter()


class TriageRequest(BaseModel):
    transcript: str = Field(..., min_length=1)


class BookingRequest(BaseModel):
    dept: str = Field(..., min_length=1)
    day: str = Field(default="tomorrow")
    name: str = Field(..., min_length=1)
    age: str = Field(..., min_length=1)
    device_id: str = Field(default="")
    mobile_number: str = Field(default="")


@router.get("/departments")
async def list_departments():
    """Return all hospital departments and metadata."""
    return {"departments": get_all_departments()}


@router.post("/triage")
async def triage_symptoms(body: TriageRequest):
    """Classify patient intent & map symptoms to a department or emergency."""
    result = classify_message(body.transcript)
    if result.get("intent") == "HOSPITAL_INFO":
        result["hospital_info"] = {
            "hospital": _SESSION_DATA["meta"]["hospital"],
            "timings": _SESSION_DATA["meta"]["timings"],
            "departments": {
                k: {
                    "doctor": v.get("doctor"),
                    "room": v.get("room"),
                    "time": v.get("time"),
                }
                for k, v in _SESSION_DATA["departments"].items()
            },
        }
    return result


@router.get("/slots/{dept}/{day}")
async def check_slots(dept: str, day: str):
    """Check remaining slots and next token number for a department and day."""
    slot = get_next_available_slot(dept, day)
    if not slot:
        raise HTTPException(
            status_code=404,
            detail=f"No slots found for department '{dept}' on '{day}'.",
        )
    return slot


@router.post("/book")
async def create_booking(body: BookingRequest):
    """Book the next available OPD token in PostgreSQL (or memory fallback)."""
    booking = book_slot(
        body.dept,
        body.day,
        body.name,
        body.age,
        device_id=body.device_id,
        mobile_number=body.mobile_number,
    )
    if not booking:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to book slot for '{body.dept}' on '{body.day}' (full or invalid).",
        )
    return booking


@router.get("/appointments/my")
async def my_appointments(
    device_id: str = Query(default=""),
    mobile_number: str = Query(default=""),
):
    """Return upcoming and recent appointments without requiring login."""
    return get_appointments_by_device_or_mobile(
        device_id=device_id,
        mobile_number=mobile_number,
    )
