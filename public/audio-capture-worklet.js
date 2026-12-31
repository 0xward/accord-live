/**
 * AudioWorkletProcessor that downsamples browser microphone audio (typically 48kHz)
 * into 16kHz 16-bit little-endian mono PCM chunks (~100ms = 1600 samples) for
 * real-time streaming to Gemini Live Translate.
 */
class Pcm16kCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.buffer = [];
    this.chunkSamples = 1600; // 100ms at 16kHz
    this.sampleCursor = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    // Compute RMS energy for reactive canvas visualization
    let sumSquares = 0;
    for (let i = 0; i < channel.length; i += 1) {
      sumSquares += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSquares / channel.length);

    const ratio = sampleRate / this.targetRate;
    while (this.sampleCursor < channel.length) {
      const idx = Math.floor(this.sampleCursor);
      const sample = Math.max(-1, Math.min(1, channel[idx]));
      this.buffer.push(sample < 0 ? sample * 0x8000 : sample * 0x7fff);
      this.sampleCursor += ratio;
    }
    this.sampleCursor -= channel.length;

    if (this.buffer.length >= this.chunkSamples) {
      const pcm = new Int16Array(this.chunkSamples);
      for (let i = 0; i < this.chunkSamples; i += 1) {
        pcm[i] = this.buffer[i];
      }
      this.buffer = this.buffer.slice(this.chunkSamples);
      this.port.postMessage({ type: "pcm", buffer: pcm.buffer, rms }, [pcm.buffer]);
    } else {
      this.port.postMessage({ type: "rms", rms });
    }

    return true;
  }
}

registerProcessor("pcm-16k-capture-processor", Pcm16kCaptureProcessor);
