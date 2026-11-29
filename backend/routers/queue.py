"""
routers/queue.py — Live OPD queue status & wait-time ETA
"""

from fastapi import APIRouter, HTTPException, Query
from services.slot_service import get_queue_status

router = APIRouter()


@router.get("/queue/{dept}")
async def queue_status(
    dept: str,
    your_token: int | None = Query(default=None, ge=1),
):
    """Return current running token and estimated wait time in minutes."""
    status = get_queue_status(dept, your_token=your_token)
    if not status:
        raise HTTPException(
            status_code=404,
            detail=f"Queue data not found for department '{dept}'.",
        )
    return status
