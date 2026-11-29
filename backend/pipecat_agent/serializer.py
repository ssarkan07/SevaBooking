"""
pipecat_agent/serializer.py
---------------------------
Lightweight FrameSerializer for browser <-> FastAPI WebSocket streaming:
  - Binary frames (bytes): 16kHz / 22.05kHz mono Int16 PCM audio
  - Text frames (JSON):    control & interruption events
"""

import json
from pipecat.frames.frames import (
    AudioRawFrame,
    Frame,
    InputAudioRawFrame,
    InterruptionFrame,
    TTSStartedFrame,
    TTSStoppedFrame,
)
from pipecat.serializers.base_serializer import FrameSerializer


class BoloWebSocketSerializer(FrameSerializer):
    """Serializes audio frames as raw PCM bytes and control frames as JSON."""

    def __init__(self, sample_rate: int = 16000):
        super().__init__()
        self._sample_rate = sample_rate

    async def serialize(self, frame: Frame) -> str | bytes | None:
        if isinstance(frame, AudioRawFrame):
            if frame.sample_rate == self._sample_rate:
                return frame.audio
            return await self._resample_audio_out(frame.audio, frame.sample_rate)
        if isinstance(frame, InterruptionFrame):
            return json.dumps({"type": "interrupt"})
        if isinstance(frame, TTSStartedFrame):
            return json.dumps({"type": "state", "state": "speaking"})
        if isinstance(frame, TTSStoppedFrame):
            return json.dumps({"type": "state", "state": "listening"})
        return None

    async def deserialize(self, data: str | bytes) -> Frame | None:
        if isinstance(data, bytes) and len(data) > 0:
            return InputAudioRawFrame(
                audio=data,
                sample_rate=self._sample_rate,
                num_channels=1,
            )
        return None
