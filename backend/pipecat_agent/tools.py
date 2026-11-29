"""
pipecat_agent/tools.py
----------------------
Wraps Bolo OPD's deterministic hospital services (symptom triage,
slot booking, queue ETA, and hospital timings) as Pipecat FunctionSchemas
so `sarvam-105b-conversations` never hallucinates a token number, room,
doctor, or timing.
"""

import json
from pipecat.adapters.llm.schemas.function_schema import FunctionSchema
from pipecat.adapters.llm.schemas.tools_schema import ToolsSchema
from services.slot_service import (
    _SESSION_DATA,
    book_slot,
    get_all_departments,
    get_appointments_by_device_or_mobile,
    get_next_available_slot,
    get_queue_status,
)
from services.symptom_mapper import classify_message

OPD_FUNCTIONS = [
    FunctionSchema(
        name="triage_symptoms",
        description=(
            "Analyze the patient's symptom description to detect emergencies, "
            "medicine-advice requests, hospital-info queries, or the best OPD department."
        ),
        properties={
            "transcript": {
                "type": "string",
                "description": "What the patient said about their health problem.",
            }
        },
        required=["transcript"],
    ),
    FunctionSchema(
        name="check_opd_slots",
        description="Check available OPD slots, room, time, and doctor for a department and day.",
        properties={
            "department": {
                "type": "string",
                "enum": [
                    "Paediatrics",
                    "General Medicine",
                    "Dental",
                    "Eye",
                    "Gynaecology",
                    "Orthopaedics",
                ],
            },
            "day": {
                "type": "string",
                "enum": ["today", "tomorrow", "day_after"],
                "description": "today (aaj), tomorrow (kal/udya), or day_after (parso/parva).",
            },
        },
        required=["department", "day"],
    ),
    FunctionSchema(
        name="save_patient_details",
        description=(
            "Save or update the patient's name and/or age once spoken. "
            "Call this even if only one of name or age is provided so it is locked in the UI."
        ),
        properties={
            "patient_name": {
                "type": "string",
                "description": "Extracted patient name, if provided in this turn.",
            },
            "patient_age": {
                "type": "string",
                "description": "Extracted patient age (e.g. '5' or '32'), if provided in this turn.",
            },
            "replace_name": {
                "type": "boolean",
                "description": "Set true ONLY if the patient explicitly asked to change their previously saved name.",
            },
            "replace_age": {
                "type": "boolean",
                "description": "Set true ONLY if the patient explicitly asked to change their previously saved age.",
            },
        },
        required=[],
    ),
    FunctionSchema(
        name="book_opd_slot",
        description=(
            "Book an OPD appointment token once department, patient name, "
            "patient age, and preferred day are confirmed."
        ),
        properties={
            "department": {
                "type": "string",
                "enum": [
                    "Paediatrics",
                    "General Medicine",
                    "Dental",
                    "Eye",
                    "Gynaecology",
                    "Orthopaedics",
                ],
            },
            "day": {
                "type": "string",
                "enum": ["today", "tomorrow", "day_after"],
            },
            "patient_name": {"type": "string"},
            "patient_age": {"type": "string"},
        },
        required=["department", "day", "patient_name", "patient_age"],
    ),
    FunctionSchema(
        name="check_queue_status",
        description="Check the current running token and estimated wait time in minutes.",
        properties={
            "department": {
                "type": "string",
                "enum": [
                    "Paediatrics",
                    "General Medicine",
                    "Dental",
                    "Eye",
                    "Gynaecology",
                    "Orthopaedics",
                ],
            },
            "your_token": {
                "type": "integer",
                "description": "Optional patient token number to compute exact wait time.",
            },
        },
        required=["department"],
    ),
    FunctionSchema(
        name="get_hospital_timings",
        description="Get Malegaon Government Hospital OPD timings, doctors, and room numbers.",
        properties={},
        required=[],
    ),
    FunctionSchema(
        name="get_patient_appointments",
        description=(
            "Fetch the patient's upcoming and recent OPD appointments using their "
            "automatic device ID or an optional spoken mobile number (no password needed)."
        ),
        properties={
            "mobile_number": {
                "type": "string",
                "description": "Optional 10-digit mobile number if the patient spoke it.",
            }
        },
        required=[],
    ),
]

OPD_TOOLS = ToolsSchema(standard_tools=OPD_FUNCTIONS)


async def execute_opd_tool(name: str, arguments: dict, device_id: str = "") -> str:
    """Execute a tool call deterministically against PostgreSQL & services."""
    if name == "triage_symptoms":
        res = classify_message(arguments.get("transcript", ""))
        return json.dumps(res, ensure_ascii=False)

    if name == "check_opd_slots":
        res = get_next_available_slot(
            arguments.get("department", "General Medicine"),
            arguments.get("day", "tomorrow"),
        )
        return json.dumps(res or {"error": "Slot not found"}, ensure_ascii=False)

    if name == "save_patient_details":
        return json.dumps(
            {
                "patient_name": (arguments.get("patient_name") or "").strip(),
                "patient_age": str(arguments.get("patient_age") or "").strip(),
                "replace_name": bool(arguments.get("replace_name", False)),
                "replace_age": bool(arguments.get("replace_age", False)),
            },
            ensure_ascii=False,
        )

    if name == "book_opd_slot":
        res = book_slot(
            arguments.get("department", "General Medicine"),
            arguments.get("day", "tomorrow"),
            arguments.get("patient_name", "Patient"),
            arguments.get("patient_age", "30"),
            device_id=device_id,
        )
        return json.dumps(res or {"error": "Booking failed"}, ensure_ascii=False)

    if name == "get_patient_appointments":
        res = get_appointments_by_device_or_mobile(
            device_id=device_id,
            mobile_number=arguments.get("mobile_number", ""),
        )
        return json.dumps(res, ensure_ascii=False)

    if name == "check_queue_status":
        res = get_queue_status(
            arguments.get("department", "Paediatrics"),
            your_token=arguments.get("your_token"),
        )
        return json.dumps(res or {"error": "Queue not found"}, ensure_ascii=False)

    if name == "get_hospital_timings":
        depts = get_all_departments()
        dept_details = {}
        for dept_name, meta in depts.items():
            availability = {}
            for day_key in ("today", "tomorrow", "day_after"):
                slot = get_next_available_slot(dept_name, day_key)
                availability[day_key] = (
                    f"{slot['available']} slots available"
                    if slot and slot["available"] > 0
                    else "not available / full"
                )
            dept_details[dept_name] = {
                "doctor": meta.get("doctor"),
                "room": meta.get("room"),
                "time": meta.get("time"),
                "availability": availability,
            }
        info = {
            "hospital": _SESSION_DATA["meta"]["hospital"],
            "timings": _SESSION_DATA["meta"]["timings"],
            "departments": dept_details,
        }
        return json.dumps(info, ensure_ascii=False)

    return json.dumps({"error": f"Unknown tool: {name}"})
