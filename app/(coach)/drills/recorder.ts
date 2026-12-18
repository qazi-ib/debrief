// The microphone, the recorder and the level meter.
//
// The page asks for the microphone as soon as the coach presses Spin (a tap,
// so phones allow it), keeps it open through the preparation, and starts
// recording by itself at zero. iPhones record audio/mp4; everything else
// audio/webm, if the browser says it can.

export type MicState = "idle" | "asking" | "ok" | "blocked" | "none";

export function isIphone(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  // iPads that say they are Macs still have touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const can = (t: string) => {
    try {
      return MediaRecorder.isTypeSupported(t);
    } catch {
      return false;
    }
  };
  const order = isIphone()
    ? ["audio/mp4", "audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/webm"]
    : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/mp4;codecs=mp4a.40.2"];
  return order.find(can) ?? "";
}

export function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined"
  );
}

export async function askForMic(): Promise<{ state: MicState; stream: MediaStream | null }> {
  if (!canRecord()) return { state: "none", stream: null };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    return { state: "ok", stream };
  } catch (err) {
    const name = (err as { name?: string })?.name ?? "";
    // No microphone at all is "none"; everything else is a refusal.
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      return { state: "none", stream: null };
    }
    return { state: "blocked", stream: null };
  }
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

// A level from 0 to 1, read from the microphone many times a second.
export class LevelMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private buf: Uint8Array<ArrayBuffer> | null = null;

  // Made inside a tap, so Safari lets it run.
  prime(): void {
    if (this.ctx) return;
    const AC =
      typeof window !== "undefined"
        ? window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AC) return;
    try {
      this.ctx = new AC();
      void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  attach(stream: MediaStream): void {
    this.prime();
    if (!this.ctx) return;
    try {
      this.source?.disconnect();
      this.source = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.buf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      this.source.connect(this.analyser);
      void this.ctx.resume();
    } catch {
      this.analyser = null;
    }
  }

  level(): number {
    if (!this.analyser || !this.buf) return 0;
    this.analyser.getByteTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) {
      const v = (this.buf[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.buf.length);
    // Speech sits around 0.02 to 0.2; stretch it so talking fills the bar.
    return Math.min(1, rms * 5);
  }

  close(): void {
    try {
      this.source?.disconnect();
      void this.ctx?.close();
    } catch {
      // already closed
    }
    this.ctx = null;
    this.analyser = null;
    this.source = null;
  }
}
