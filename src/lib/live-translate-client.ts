"use client";

import type { PartySide } from "./types";

export interface LiveTranslateCallbacks {
  onStatus: (status: "connecting" | "listening" | "translating" | "closed") => void;
  onInputLevel: (level: number) => void;
  onOutputLevel: (level: number) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onComplete: (result: {
    originalText: string;
    translatedText: string;
    latencyMs: number;
    model: string;
  }) => void;
  onError: (message: string) => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isTinyAllZeroPcm(bytes: Uint8Array): boolean {
  if (bytes.length === 0 || bytes.length > 4) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] !== 0) return false;
  }
  return true;
}

export class LiveTranslateSession {
  private ws: WebSocket | null = null;
  private captureCtx: AudioContext | null = null;
  private playbackCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private nextPlaybackTime = 0;
  private inputTranscript = "";
  private outputTranscript = "";
  private startedAt = 0;
  private modelName = "gemini-4-live-translate";
  private finalized = false;
  private finishTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly callbacks: LiveTranslateCallbacks) {}

  async start(params: {
    side: PartySide;
    sourceLang: string;
    targetLang: string;
    glossaryContext?: string;
    customApiKey?: string;
  }): Promise<void> {
    this.startedAt = Date.now();
    this.inputTranscript = "";
    this.outputTranscript = "";
    this.finalized = false;
    this.callbacks.onStatus("connecting");

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (params.customApiKey) {
      headers["x-gemini-api-key"] = params.customApiKey;
    }

    const tokenResponse = await fetch("/api/translate/token", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sourceLang: params.sourceLang,
        targetLang: params.targetLang,
        glossaryContext: params.glossaryContext,
      }),
    });

    if (!tokenResponse.ok) {
      const errData = (await tokenResponse.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Unable to authorize live voice translation.");
    }

    const { token, model } = (await tokenResponse.json()) as {
      token: string;
      model: string;
    };
    this.modelName = model;

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });

    this.captureCtx = new AudioContext();
    await this.captureCtx.audioWorklet.addModule("/audio-capture-worklet.js");

    this.playbackCtx = new AudioContext({ sampleRate: 24000 });
    this.nextPlaybackTime = this.playbackCtx.currentTime;

    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: `models/${this.modelName}`,
            },
          }),
        );
      };

      ws.onmessage = async (event) => {
        try {
          const text =
            typeof event.data === "string"
              ? event.data
              : event.data instanceof Blob
                ? await event.data.text()
                : new TextDecoder().decode(event.data as ArrayBuffer);

          const payload = JSON.parse(text) as {
            setupComplete?: unknown;
            serverContent?: {
              inputTranscription?: { text?: string };
              outputTranscription?: { text?: string };
              turnComplete?: boolean;
              generationComplete?: boolean;
              modelTurn?: {
                parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
              };
            };
          };

          if (payload.setupComplete !== undefined) {
            this.attachMicPipeline();
            this.callbacks.onStatus("listening");
            resolve();
            return;
          }

          const sc = payload.serverContent;
          if (!sc) return;

          if (sc.inputTranscription?.text) {
            this.inputTranscript = `${this.inputTranscript} ${sc.inputTranscription.text}`.trim();
            this.callbacks.onInputTranscript(this.inputTranscript);
          }

          if (sc.outputTranscription?.text) {
            this.outputTranscript = `${this.outputTranscript} ${sc.outputTranscription.text}`.trim();
            this.callbacks.onOutputTranscript(this.outputTranscript);
          }

          if (sc.modelTurn?.parts) {
            for (const part of sc.modelTurn.parts) {
              const b64 = part.inlineData?.data;
              if (b64) {
                this.callbacks.onStatus("translating");
                this.enqueuePcm24k(b64);
              }
            }
          }

          if (sc.turnComplete || sc.generationComplete) {
            if (this.finishTimer) {
              clearTimeout(this.finishTimer);
              this.finishTimer = null;
              this.completeAndCleanup();
            }
          }
        } catch {
          // Ignore non-JSON frames.
        }
      };

      ws.onerror = () => {
        const message = "Live translation WebSocket connection failed.";
        this.callbacks.onError(message);
        reject(new Error(message));
      };

      ws.onclose = () => {
        if (!this.finalized) {
          this.completeAndCleanup();
        }
      };
    });
  }

  private attachMicPipeline() {
    if (!this.captureCtx || !this.mediaStream) return;
    const source = this.captureCtx.createMediaStreamSource(this.mediaStream);
    const worklet = new AudioWorkletNode(this.captureCtx, "pcm-16k-capture-processor");
    this.workletNode = worklet;

    worklet.port.onmessage = (event) => {
      const msg = event.data as { type: string; buffer?: ArrayBuffer; rms?: number };
      if (typeof msg.rms === "number") {
        this.callbacks.onInputLevel(Math.min(1, msg.rms * 5.5));
      }
      if (msg.type === "pcm" && msg.buffer && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                data: arrayBufferToBase64(msg.buffer),
                mimeType: "audio/pcm;rate=16000",
              },
            },
          }),
        );
      }
    };

    source.connect(worklet);
  }

  private enqueuePcm24k(base64: string) {
    if (!this.playbackCtx) return;
    const bytes = base64ToUint8Array(base64);
    if (isTinyAllZeroPcm(bytes) || bytes.byteLength < 2) return;

    const sampleCount = Math.floor(bytes.byteLength / 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
    const floats = new Float32Array(sampleCount);
    let sumSquares = 0;

    for (let i = 0; i < sampleCount; i += 1) {
      const int16 = view.getInt16(i * 2, true);
      const norm = int16 / 32768;
      floats[i] = norm;
      sumSquares += norm * norm;
    }

    const rms = Math.sqrt(sumSquares / Math.max(1, sampleCount));
    this.callbacks.onOutputLevel(Math.min(1, rms * 4.5));

    const audioBuffer = this.playbackCtx.createBuffer(1, sampleCount, 24000);
    audioBuffer.copyToChannel(floats, 0);

    const node = this.playbackCtx.createBufferSource();
    node.buffer = audioBuffer;
    node.connect(this.playbackCtx.destination);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextPlaybackTime);
    node.start(startAt);
    this.nextPlaybackTime = startAt + audioBuffer.duration;

    node.onended = () => {
      if (this.playbackCtx && this.playbackCtx.currentTime >= this.nextPlaybackTime - 0.04) {
        this.callbacks.onOutputLevel(0);
      }
    };
  }

  stopAndFinish() {
    this.stopMicCapture();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      this.callbacks.onStatus("translating");
      this.finishTimer = setTimeout(() => {
        this.completeAndCleanup();
      }, 3600);
    } else {
      this.completeAndCleanup();
    }
  }

  cancel() {
    this.finalized = true;
    if (this.finishTimer) clearTimeout(this.finishTimer);
    this.stopMicCapture();
    this.closeAll();
    this.callbacks.onStatus("closed");
  }

  private stopMicCapture() {
    this.workletNode?.disconnect();
    this.workletNode = null;
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;
    this.callbacks.onInputLevel(0);
  }

  private completeAndCleanup() {
    if (this.finalized) return;
    this.finalized = true;
    if (this.finishTimer) {
      clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }

    const originalText = this.inputTranscript.trim();
    const translatedText = this.outputTranscript.trim();
    const latencyMs = Date.now() - this.startedAt;

    this.closeAll();
    this.callbacks.onStatus("closed");

    if (originalText || translatedText) {
      this.callbacks.onComplete({
        originalText: originalText || translatedText,
        translatedText: translatedText || originalText,
        latencyMs,
        model: this.modelName,
      });
    }
  }

  private closeAll() {
    try {
      this.ws?.close();
    } catch {
      // Ignore close errors.
    }
    this.ws = null;
    void this.captureCtx?.close();
    this.captureCtx = null;
    // Allow queued translated audio to finish playing naturally before closing playback context
    const ctx = this.playbackCtx;
    this.playbackCtx = null;
    if (ctx) {
      const remainingMs = Math.max(250, (this.nextPlaybackTime - ctx.currentTime) * 1000 + 250);
      setTimeout(() => {
        void ctx.close();
      }, remainingMs);
    }
  }
}

export async function playBase64Audio(
  base64: string,
  mimeType: string,
  onLevel?: (level: number) => void,
): Promise<void> {
  const bytes = base64ToUint8Array(base64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType || "audio/wav" });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve) => {
    const audio = new Audio(url);
    let rafId = 0;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      onLevel?.(0);
      URL.revokeObjectURL(url);
      resolve();
    };

    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        onLevel?.(Math.min(1, Math.sqrt(sum / data.length) * 4.5));
        rafId = requestAnimationFrame(tick);
      };

      audio.onplay = () => {
        void ctx.resume();
        rafId = requestAnimationFrame(tick);
      };
      audio.onended = () => {
        void ctx.close();
        cleanup();
      };
      audio.onerror = () => {
        void ctx.close();
        cleanup();
      };
      void audio.play().catch(() => {
        void ctx.close();
        cleanup();
      });
    } catch {
      audio.onended = cleanup;
      audio.onerror = cleanup;
      void audio.play().catch(cleanup);
    }
  });
}
