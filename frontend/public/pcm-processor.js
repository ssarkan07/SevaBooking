/**
 * public/pcm-processor.js
 * -----------------------
 * AudioWorkletProcessor that downsamples browser microphone audio
 * (e.g. 48kHz / 44.1kHz) to 16kHz mono Int16 PCM and emits chunks
 * plus RMS audio level to the main thread for Pipecat streaming.
 */

class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this._buffer = []
    this._targetRate = 16000
    this._chunkSamples = 320 // 20ms @ 16kHz
  }

  process(inputs) {
    const input = inputs[0]
    if (!input || !input[0]) return true

    const channel = input[0]
    const ratio = sampleRate / this._targetRate

    let sumSq = 0
    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i]
    }
    const rms = Math.sqrt(sumSq / channel.length)

    // Linear downsample to 16kHz
    for (let i = 0; i < channel.length; i += ratio) {
      const idx = Math.floor(i)
      const s = Math.max(-1, Math.min(1, channel[idx]))
      const int16 = s < 0 ? s * 0x8000 : s * 0x7fff
      this._buffer.push(int16)
    }

    while (this._buffer.length >= this._chunkSamples) {
      const chunk = new Int16Array(this._buffer.splice(0, this._chunkSamples))
      this.port.postMessage({ pcm: chunk.buffer, rms }, [chunk.buffer])
    }

    return true
  }
}

registerProcessor('pcm-processor', PCMProcessor)
