"""
Bolo OPD — FastAPI Backend Entry Point
=======================================
Starts the app, registers all routers, and configures CORS so the
Vite dev server (port 5173) can call the API (port 8000).

Run with:
    uvicorn main:app --reload --port 8000
"""

import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# Load .env file (SARVAM_API_KEY, DATABASE_URL, MOCK_MODE)
load_dotenv()

from db.database import close_pool, init_db, is_db_configured
from db.seed import seed_from_json
# Import routers (Phase 2 will add real logic inside each)
from routers import stt, tts, booking, queue as queue_router, llm, ws_voice


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize PostgreSQL schema/seed on startup and close pool on shutdown."""
    if is_db_configured():
        init_db()
        seed_from_json()
    yield
    close_pool()


app = FastAPI(
    title="Bolo OPD API",
    description="Voice-first OPD appointment booking for Malegaon Government Hospital",
    version="1.0.0",
    lifespan=lifespan,
)

# ------------------------------------------------------------------
# CORS — allow the React Vite dev server and any same-host origin
# ------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",   # Vite dev server
        "http://127.0.0.1:5173",
        "http://localhost:8000",   # Same-port (production static serve)
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------------
# Register routers — all endpoints live under /api
# ------------------------------------------------------------------
app.include_router(stt.router,          prefix="/api", tags=["Speech-to-Text"])
app.include_router(tts.router,          prefix="/api", tags=["Text-to-Speech"])
app.include_router(booking.router,      prefix="/api", tags=["Booking"])
app.include_router(queue_router.router, prefix="/api", tags=["Queue"])
app.include_router(llm.router,          prefix="/api", tags=["LLM Response"])
app.include_router(ws_voice.router,     tags=["Pipecat Live Voice"])


# ------------------------------------------------------------------
# Health check — confirms backend is reachable
# ------------------------------------------------------------------
@app.get("/health", tags=["System"])
async def health_check():
    """Quick ping to verify the backend is running."""
    mock_mode = os.getenv("MOCK_MODE", "false").lower() == "true"
    return {
        "status": "ok",
        "service": "Bolo OPD API",
        "version": "1.0.0",
        "mock_mode": mock_mode,
        "database": "postgresql" if is_db_configured() else "in-memory",
    }


@app.get("/", tags=["System"])
async def root():
    return {"message": "Bolo OPD API is running. Visit /docs for Swagger UI."}
