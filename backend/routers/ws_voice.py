"""
routers/ws_voice.py — Real-time WebSocket endpoint for Pipecat voice streaming
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pipecat_agent.pipeline import run_bolo_voice_pipeline

router = APIRouter()


@router.websocket("/ws/voice")
async def voice_websocket(websocket: WebSocket):
    """Accept a client WebSocket and run the Pipecat live voice pipeline."""
    await websocket.accept()
    device_id = websocket.query_params.get("device_id", "")
    preferred_lang = websocket.query_params.get("lang", "")
    try:
        await run_bolo_voice_pipeline(
            websocket, device_id=device_id, preferred_lang=preferred_lang
        )
    except WebSocketDisconnect:
        pass
